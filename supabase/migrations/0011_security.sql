-- Pre-launch security hardening (from the audit).

-- ============ helper lookups only answer about yourself ============
-- These run inside RLS policies and other functions, always with auth.uid() as one side. Called
-- directly over the API they used to answer questions about any two students (who is matched,
-- who blocked whom, who has Plus); now they only answer for the caller.
create or replace function public.are_matched(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.uid() in (a, b), false)
    and exists(select 1 from matches where user_a = least(a, b) and user_b = greatest(a, b));
$$;

create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(auth.uid() in (a, b), false)
    and exists(select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.is_plus(uid uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select plus_until > now() from profiles where id = auth.uid() and coalesce(uid, auth.uid()) = auth.uid()), false);
$$;

-- ============ what other students can see of you ============
-- A "card": your profile minus the private parts. Matches (and admins) still read the full row.
--  * interested_in, gender, stealth, plus_until and suspended are never shown
--  * "Quietly curious" (something_more) only shows to people who chose it too
--  * blurred photos are withheld entirely until you connect, so their URLs never leave the server
create or replace function public.safe_card(p public.profiles, viewer uuid)
returns public.profiles language plpgsql stable security definer set search_path = public as $$
declare
  me_curious boolean := exists(select 1 from profiles where id = viewer and 'something_more' = any(intents));
  connected boolean := exists(select 1 from matches where user_a = least(viewer, p.id) and user_b = greatest(viewer, p.id));
begin
  if p.id = viewer or connected then return p; end if;
  p.interested_in := null;
  p.gender := null;
  p.stealth := false;
  p.plus_until := null;
  p.suspended := false;
  if not me_curious then p.intents := array_remove(p.intents, 'something_more'); end if;
  if p.blur_photos then p.photos := '{}'; end if;
  return p;
end $$;
revoke execute on function public.safe_card(public.profiles, uuid) from public, anon, authenticated;

-- cards for people you aren't matched with (hangout hosts and members)
create or replace function public.profile_cards(ids uuid[])
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select (public.safe_card(p, auth.uid())).* from profiles p
  where p.id = any(ids) and p.onboarded and not p.suspended
    and not exists(select 1 from blocks b where (b.blocker = auth.uid() and b.blocked = p.id) or (b.blocker = p.id and b.blocked = auth.uid()))
  limit 200;
$$;
revoke execute on function public.profile_cards(uuid[]) from public, anon;
grant execute on function public.profile_cards(uuid[]) to authenticated;

drop policy if exists "profiles readable unless blocked" on public.profiles;
create policy "profiles: self, connections, admins" on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or public.is_admin()
    or (public.are_matched((select auth.uid()), id) and not public.is_blocked((select auth.uid()), id))
  );

create or replace function public.discover_v2(
    p_intent text default null, p_limit int default 30,
    p_level smallint default null, p_faculty text default null, p_hall text default null, p_interest text default null
)
returns setof public.profiles language plpgsql stable security definer set search_path = public as $$
declare
  me public.profiles;
  plus boolean := is_plus();
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.suspended then return; end if;
  -- only people who chose "Quietly curious" may browse it
  if p_intent = 'something_more' and not ('something_more' = any(me.intents)) then return; end if;
  return query
    select (public.safe_card(p, me.id)).* from profiles p
    where p.id <> me.id
      and p.onboarded
      and not p.suspended
      and not exists (select 1 from swipes s where s.swiper = me.id and s.swiped = p.id)
      and not is_blocked(me.id, p.id)
      and not (p.stealth and coalesce(p.plus_until > now(), false)
               and not exists (select 1 from swipes s2 where s2.swiper = p.id and s2.swiped = me.id and s2.action in ('like','crush')))
      and (p_intent is null or p_intent = any(p.intents))
      and (
        coalesce(p_intent, '') <> 'something_more'
        or ((me.interested_in = 'everyone' or me.interested_in = p.gender)
            and (p.interested_in = 'everyone' or p.interested_in = me.gender))
      )
      and (not plus or p_level is null or p.level = p_level)
      and (not plus or p_faculty is null or p.faculty = p_faculty)
      and (not plus or p_hall is null or p.hall = p_hall)
      and (not plus or p_interest is null or p_interest = any(p.interests))
    order by (p.last_seen > now() - interval '1 day') desc,
             cardinality(array(select unnest(p.interests) intersect select unnest(me.interests))) desc,
             p.created_at desc
    limit least(coalesce(p_limit, 30), 50);
end $$;

create or replace function public.likes_received()
returns setof public.profiles language plpgsql stable security definer set search_path = public as $$
begin
  if not is_plus() then raise exception 'plus_required'; end if;
  return query
    select (public.safe_card(p, auth.uid())).* from swipes s join profiles p on p.id = s.swiper
    where s.swiped = auth.uid() and s.action = 'like' and p.onboarded and not p.suspended
      and not exists (select 1 from swipes m where m.swiper = auth.uid() and m.swiped = s.swiper)
      and not is_blocked(auth.uid(), s.swiper)
    order by s.created_at desc
    limit 100;
end $$;

-- ============ matching ============
-- one swipe at a time per student (the daily and crush limits can't be raced), and a match only
-- counts as a crush when BOTH sides crushed: liking someone who crushed you no longer reveals it
create or replace function public.swipe(target uuid, act text)
returns json language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  plus boolean := is_plus();
  theirs text;
  mid uuid;
  crushes int;
  today int;
begin
  if me is null then raise exception 'not authenticated'; end if;
  perform pg_advisory_xact_lock(hashtext('swipe:' || me::text));
  if is_suspended() then raise exception 'Your account is suspended'; end if;
  if act not in ('like','pass','crush') then raise exception 'bad action'; end if;
  if target = me or not exists(select 1 from profiles where id = target and onboarded and not suspended) then
    return json_build_object('matched', false);
  end if;
  if is_blocked(me, target) then return json_build_object('matched', false); end if;
  if not plus then
    select count(*) into today from swipes
    where swiper = me and created_at >= (date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos');
    if today >= 30 then raise exception 'daily_limit'; end if;
  end if;
  if act = 'crush' then
    select count(*) into crushes from swipes where swiper = me and action = 'crush'
      and not exists (select 1 from matches where user_a = least(me, swiped) and user_b = greatest(me, swiped));
    if crushes >= (case when plus then 10 else 3 end) then
      raise exception 'crush_limit';
    end if;
  end if;

  insert into swipes (swiper, swiped, action) values (me, target, act)
  on conflict (swiper, swiped) do update set action = excluded.action, created_at = now();

  if act in ('like','crush') then
    select action into theirs from swipes where swiper = target and swiped = me;
    if theirs in ('like','crush') then
      insert into matches (user_a, user_b, via_crush)
      values (least(me,target), greatest(me,target), act = 'crush' and theirs = 'crush')
      on conflict (user_a, user_b) do update set via_crush = matches.via_crush or excluded.via_crush
      returning id into mid;
      return json_build_object('matched', true, 'match_id', mid, 'crush', act = 'crush' and theirs = 'crush');
    end if;
  end if;
  return json_build_object('matched', false);
end $$;

-- unmatching sticks: both sides' old likes become passes, so a fresh "like" can't rebuild the match
create or replace function public.on_unmatch()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update swipes set action = 'pass'
  where (swiper = old.user_a and swiped = old.user_b) or (swiper = old.user_b and swiped = old.user_a);
  return old;
end $$;
revoke execute on function public.on_unmatch() from public, anon, authenticated;
drop trigger if exists on_match_deleted on public.matches;
create trigger on_match_deleted after delete on public.matches
  for each row execute function public.on_unmatch();

-- blocking ends the connection on the server (not just in the app) and files one report, not one per call
create or replace function public.block_user(target uuid, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or me = target then return; end if;
  if is_suspended() then raise exception 'Your account is suspended'; end if;
  insert into blocks (blocker, blocked) values (me, target) on conflict do nothing;
  if found and reason is not null then
    insert into reports (reporter, reported, reason) values (me, target, left(reason, 200));
  end if;
  delete from matches where user_a = least(me, target) and user_b = greatest(me, target);
end $$;

-- reports only arrive through block_user (which sets the fields itself)
drop policy if exists "file reports" on public.reports;

-- ============ hangouts ============
create or replace function public.hangout_open(h uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(
    select 1 from hangouts x
    where x.id = h and x.starts_at > now() - interval '1 hour'
      and (select count(*) from hangout_members m where m.hangout_id = h) < x.capacity
      and not exists(select 1 from blocks b where (b.blocker = x.host_id and b.blocked = auth.uid()) or (b.blocker = auth.uid() and b.blocked = x.host_id))
  );
$$;
revoke execute on function public.hangout_open(uuid) from public, anon;
grant execute on function public.hangout_open(uuid) to authenticated;

drop policy if exists "hangout has room" on public.hangout_members;
create policy "hangout has room" on public.hangout_members as restrictive for insert to authenticated
  with check (public.hangout_open(hangout_id) or exists(select 1 from hangouts x where x.id = hangout_id and x.host_id = (select auth.uid())));

drop policy if exists "read hangouts" on public.hangouts;
create policy "read hangouts" on public.hangouts for select to authenticated
  using (not public.is_blocked((select auth.uid()), host_id));
drop policy if exists "read hangout members" on public.hangout_members;
create policy "read hangout members" on public.hangout_members for select to authenticated
  using (not public.is_blocked((select auth.uid()), user_id));

-- ============ profile columns students can't fake ============
create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public as $$
declare
  ph text;
  mine text;
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.verified := old.verified;
    new.created_at := old.created_at;
    new.suspended := old.suspended;
    new.plus_until := old.plus_until;
    new.last_seen := least(new.last_seen, now());
    -- photos must be your own uploads in dorcmeet's storage (no tracking pixels or someone else's pictures)
    mine := 'https://gyokexidsrjekzpicrnq.supabase.co/storage/v1/object/public/photos/' || new.id::text || '/';
    foreach ph in array coalesce(new.photos, '{}') loop
      if left(ph, length(mine)) <> mine then raise exception 'Photos must be uploaded through dorcmeet'; end if;
    end loop;
    if cardinality(new.photos) > 6 then raise exception 'Up to 6 photos'; end if;
  end if;
  return new;
end $$;

-- suspended accounts can't keep sharing their spot or editing their profile
drop policy if exists "suspended cannot share spot" on public.campus_presence;
create policy "suspended cannot share spot" on public.campus_presence as restrictive for insert to authenticated
  with check (not public.is_suspended());
drop policy if exists "suspended cannot update spot" on public.campus_presence;
create policy "suspended cannot update spot" on public.campus_presence as restrictive for update to authenticated
  using (not public.is_suspended());
drop policy if exists "suspended cannot edit profile" on public.profiles;
create policy "suspended cannot edit profile" on public.profiles as restrictive for update to authenticated
  using (not public.is_suspended());

-- presence policies: evaluate auth.uid() once per query, not per row
drop policy if exists "presence: own or connections" on public.campus_presence;
create policy "presence: own or connections" on public.campus_presence for select to authenticated
  using (
    user_id = (select auth.uid())
    or (updated_at > now() - interval '2 hours'
        and public.are_matched((select auth.uid()), user_id)
        and not public.is_blocked((select auth.uid()), user_id))
  );
drop policy if exists "presence: insert own" on public.campus_presence;
create policy "presence: insert own" on public.campus_presence for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "presence: update own" on public.campus_presence;
create policy "presence: update own" on public.campus_presence for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "presence: delete own" on public.campus_presence;
create policy "presence: delete own" on public.campus_presence for delete to authenticated using (user_id = (select auth.uid()));

-- ============ push subscriptions: real push services only, a few devices each ============
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_show_preview boolean, p_disguise boolean, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if is_suspended() then raise exception 'Your account is suspended'; end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9.-]+\.notify\.windows\.com|[a-z0-9.-]+\.push\.apple\.com)/' then
    raise exception 'bad endpoint';
  end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth, show_preview, disguise, user_agent)
  values (p_endpoint, auth.uid(), left(p_p256dh, 200), left(p_auth, 100), p_show_preview, p_disguise, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    show_preview = excluded.show_preview, disguise = excluded.disguise, user_agent = excluded.user_agent;
  -- keep the 8 newest devices
  delete from push_subscriptions where user_id = auth.uid() and endpoint in (
    select endpoint from push_subscriptions where user_id = auth.uid() order by created_at desc offset 8);
end $$;

-- ============ sign-in codes: no brute force, no email bombing ============
alter table public.email_codes
  add column if not exists fails int not null default 0,
  add column if not exists fails_since timestamptz;

create table if not exists public.email_sends (
  id bigint generated always as identity primary key,
  email text not null,
  ip text not null default '',
  at timestamptz not null default now()
);
create index if not exists email_sends_at_idx on public.email_sends(at);
create index if not exists email_sends_ip_idx on public.email_sends(ip, at);
alter table public.email_sends enable row level security;

-- Reserve a send: 55 s between codes, 5 per hour per address, 20 per hour per IP, and a global
-- daily budget so a script can't burn the mail quota. Returns 'ok', 'wait:<seconds>', 'too_many' or 'busy'.
create or replace function public.claim_email_send(p_email text, p_hash text, p_ip text)
returns text language plpgsql security definer set search_path = public as $$
declare
  r email_codes;
begin
  if (select count(*) from email_sends where at > now() - interval '24 hours') >= 450 then return 'busy'; end if;
  if coalesce(p_ip, '') <> '' and (select count(*) from email_sends where ip = p_ip and at > now() - interval '1 hour') >= 20 then
    return 'too_many';
  end if;
  insert into email_codes as e (email, code_hash, expires_at, attempts, sent_at, window_start, sends_in_window)
  values (p_email, p_hash, now() + interval '10 minutes', 0, now(), now(), 1)
  on conflict (email) do update set
    code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now(),
    window_start = case when e.window_start < now() - interval '1 hour' then now() else e.window_start end,
    sends_in_window = case when e.window_start < now() - interval '1 hour' then 1 else e.sends_in_window + 1 end
  where e.sent_at < now() - interval '55 seconds'
    and (e.window_start < now() - interval '1 hour' or e.sends_in_window < 5)
  returning * into r;
  if r.email is null then
    select * into r from email_codes where email = p_email;
    if r.sent_at > now() - interval '55 seconds' then
      return 'wait:' || ceil(55 - extract(epoch from now() - r.sent_at))::int;
    end if;
    return 'too_many';
  end if;
  insert into email_sends (email, ip) values (p_email, coalesce(p_ip, ''));
  return 'ok';
end $$;

-- Check a code atomically: the attempt is counted (row-locked) before comparing, so parallel guesses
-- can't share one attempt. 5 tries per code, and 15 wrong tries per address per day across resends.
-- Returns 'ok', 'expired', 'locked' or 'wrong:<tries left>'.
create or replace function public.consume_email_code(p_email text, p_hash text)
returns text language plpgsql security definer set search_path = public as $$
declare
  r email_codes;
begin
  update email_codes set attempts = attempts + 1
  where email = p_email and expires_at > now() and attempts < 5
    and not (fails >= 15 and fails_since > now() - interval '24 hours')
  returning * into r;
  if r.email is null then
    return case when exists(select 1 from email_codes where email = p_email and expires_at > now()) then 'locked' else 'expired' end;
  end if;
  if r.code_hash <> p_hash then
    update email_codes set
      fails = case when fails_since is null or fails_since < now() - interval '24 hours' then 1 else fails + 1 end,
      fails_since = case when fails_since is null or fails_since < now() - interval '24 hours' then now() else fails_since end
    where email = p_email;
    return 'wrong:' || (5 - r.attempts);
  end if;
  delete from email_codes where email = p_email;
  return 'ok';
end $$;

revoke execute on function public.claim_email_send(text, text, text) from public, anon, authenticated;
revoke execute on function public.consume_email_code(text, text) from public, anon, authenticated;
grant execute on function public.claim_email_send(text, text, text) to service_role;
grant execute on function public.consume_email_code(text, text) to service_role;

-- ============ payments: a missing amount never counts as paid ============
create or replace function public.grant_plus(p_reference text, p_amount int)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  pay payments;
  pl plans;
  new_until timestamptz;
begin
  select * into pay from payments where reference = p_reference for update;
  if pay.reference is null then raise exception 'unknown reference'; end if;
  if pay.status = 'success' then return pay.plus_until; end if;  -- idempotent: webhook and verify may both arrive
  if p_amount is null or p_amount < pay.amount_kobo then raise exception 'amount mismatch'; end if;
  select * into pl from plans where id = pay.plan_id;
  if pl.id is null then raise exception 'unknown plan'; end if;
  update profiles set plus_until = greatest(coalesce(plus_until, now()), now()) + make_interval(days => pl.days)
  where id = pay.user_id
  returning plus_until into new_until;
  update payments set status = 'success', paid_at = now(), plus_until = new_until where reference = p_reference;
  return new_until;
end $$;

-- ============ least privilege ============
-- RLS doesn't cover TRUNCATE; the API can't send it, but nobody needs these privileges.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
-- messages: the app sets only these columns (not created_at/read_at, so nobody can pin a chat to the top)
revoke insert on public.messages from authenticated;
grant insert (match_id, sender_id, kind, body, meta) on public.messages to authenticated;

-- ============ indexes for foreign keys the advisor flagged ============
create index if not exists admin_actions_admin_idx on public.admin_actions(admin_id);
create index if not exists admin_actions_target_user_idx on public.admin_actions(target_user);
create index if not exists blocks_blocked_idx on public.blocks(blocked);
create index if not exists hangout_members_user_idx on public.hangout_members(user_id);
create index if not exists hangouts_host_idx on public.hangouts(host_id);
create index if not exists messages_sender_idx on public.messages(sender_id);
create index if not exists reports_reported_idx on public.reports(reported);
create index if not exists reports_reporter_idx on public.reports(reporter);
