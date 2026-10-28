-- dorcmeet admin dashboard: roles, moderation, audit log
-- ============ ADMIN ROLE ============
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from admins where user_id = auth.uid());
$$;

create policy "admins see admin list" on public.admins for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- app owner is the first admin
insert into public.admins (user_id)
select id from auth.users where lower(email) = 'ogunleyeg0205@student.babcock.edu.ng'
on conflict do nothing;

-- ============ MODERATION COLUMNS ============
alter table public.profiles add column suspended boolean not null default false;
alter table public.reports
  add column status text not null default 'open' check (status in ('open','dismissed','actioned')),
  add column resolved_at timestamptz,
  add column resolved_by uuid references public.profiles(id) on delete set null,
  add column admin_note text not null default '';
create index reports_status_idx on public.reports(status, created_at desc);

create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target_user uuid references public.profiles(id) on delete set null,
  target_report uuid references public.reports(id) on delete set null,
  note text not null default '',
  created_at timestamptz not null default now()
);
alter table public.admin_actions enable row level security;
create policy "admins read audit log" on public.admin_actions for select to authenticated using (public.is_admin());

-- users can't lift their own suspension
create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.verified := old.verified;
    new.created_at := old.created_at;
    new.suspended := old.suspended;
  end if;
  return new;
end $$;

create or replace function public.is_suspended()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select suspended from profiles where id = auth.uid()), false);
$$;

-- suspended accounts can't act (restrictive policies AND with the existing ones)
create policy "suspended cannot message" on public.messages as restrictive for insert to authenticated
  with check (not public.is_suspended());
create policy "suspended cannot host" on public.hangouts as restrictive for insert to authenticated
  with check (not public.is_suspended());
create policy "suspended cannot join" on public.hangout_members as restrictive for insert to authenticated
  with check (not public.is_suspended());

-- admins may take down any hangout
create policy "admins remove hangouts" on public.hangouts for delete to authenticated using (public.is_admin());

-- hide suspended people from Discover and stop them swiping
create or replace function public.discover(p_intent text default null, p_limit int default 30)
returns setof public.profiles language plpgsql stable security definer set search_path = public as $$
declare
  me public.profiles;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null or me.suspended then return; end if;
  return query
    select p.* from profiles p
    where p.id <> me.id
      and p.onboarded
      and not p.suspended
      and not exists (select 1 from swipes s where s.swiper = me.id and s.swiped = p.id)
      and not is_blocked(me.id, p.id)
      and (p_intent is null or p_intent = any(p.intents))
      and (
        coalesce(p_intent, '') <> 'something_more'
        or ((me.interested_in = 'everyone' or me.interested_in = p.gender)
            and (p.interested_in = 'everyone' or p.interested_in = me.gender))
      )
    order by (p.last_seen > now() - interval '1 day') desc,
             cardinality(array(select unnest(p.interests) intersect select unnest(me.interests))) desc,
             p.created_at desc
    limit p_limit;
end $$;

create or replace function public.swipe(target uuid, act text)
returns json language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  theirs text;
  mid uuid;
  crushes int;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if is_suspended() then raise exception 'Your account is suspended'; end if;
  if act not in ('like','pass','crush') then raise exception 'bad action'; end if;
  if is_blocked(me, target) then return json_build_object('matched', false); end if;
  if act = 'crush' then
    select count(*) into crushes from swipes where swiper = me and action = 'crush'
      and not exists (select 1 from matches where user_a = least(me, swiped) and user_b = greatest(me, swiped));
    if crushes >= 3 then raise exception 'You can only hold 3 secret crushes at a time'; end if;
  end if;

  insert into swipes (swiper, swiped, action) values (me, target, act)
  on conflict (swiper, swiped) do update set action = excluded.action, created_at = now();

  if act in ('like','crush') then
    select action into theirs from swipes where swiper = target and swiped = me;
    if theirs in ('like','crush') then
      insert into matches (user_a, user_b, via_crush)
      values (least(me,target), greatest(me,target), act = 'crush' or theirs = 'crush')
      on conflict (user_a, user_b) do update set via_crush = matches.via_crush or excluded.via_crush
      returning id into mid;
      return json_build_object('matched', true, 'match_id', mid, 'crush', act = 'crush' and theirs = 'crush');
    end if;
  end if;
  return json_build_object('matched', false);
end $$;

-- ============ ADMIN RPCs (each re-checks is_admin) ============
create or replace function public.admin_overview()
returns json language plpgsql stable security definer set search_path = public as $$
declare result json;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  with days as (
    select generate_series((current_date - 13)::timestamp, current_date::timestamp, interval '1 day')::date d
  )
  select json_build_object(
    'users', (select count(*) from profiles),
    'onboarded', (select count(*) from profiles where onboarded),
    'active_24h', (select count(*) from profiles where last_seen > now() - interval '24 hours'),
    'online_now', (select count(*) from profiles where last_seen > now() - interval '5 minutes'),
    'new_7d', (select count(*) from profiles where created_at > now() - interval '7 days'),
    'suspended', (select count(*) from profiles where suspended),
    'matches', (select count(*) from matches),
    'messages', (select count(*) from messages),
    'messages_24h', (select count(*) from messages where created_at > now() - interval '24 hours'),
    'hangouts_upcoming', (select count(*) from hangouts where starts_at > now()),
    'open_reports', (select count(*) from reports where status = 'open'),
    'series', (select json_agg(json_build_object(
        'day', d,
        'signups', (select count(*) from profiles where created_at::date = d),
        'matches', (select count(*) from matches where created_at::date = d)
      ) order by d) from days),
    'levels', (select coalesce(json_agg(json_build_object('label', lvl, 'value', n) order by lvl), '[]'::json)
      from (select level::text || 'L' lvl, count(*) n from profiles where level is not null group by level) x),
    'intents', (select coalesce(json_agg(json_build_object('label', i, 'value', n) order by n desc), '[]'::json)
      from (select unnest(intents) i, count(*) n from profiles where onboarded group by 1) x),
    'gender', (select coalesce(json_agg(json_build_object('label', g, 'value', n)), '[]'::json)
      from (select coalesce(gender, 'unset') g, count(*) n from profiles group by 1) x)
  ) into result;
  return result;
end $$;

create or replace function public.admin_users(p_search text default '', p_filter text default 'all', p_limit int default 50, p_offset int default 0)
returns table (
  id uuid, email text, first_name text, alias text, gender text, level smallint, faculty text, department text,
  hall text, photo text, verified boolean, onboarded boolean, suspended boolean, is_admin boolean,
  last_seen timestamptz, created_at timestamptz, reports_against bigint, matches bigint, total bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
    with base as (
      select p.*, u.email::text as mail,
        (select count(*) from reports r where r.reported = p.id) as rep,
        (select count(*) from matches m where p.id in (m.user_a, m.user_b)) as mat,
        exists(select 1 from admins a where a.user_id = p.id) as adm
      from profiles p join auth.users u on u.id = p.id
      where (coalesce(p_search, '') = ''
        or u.email ilike '%' || p_search || '%'
        or p.first_name ilike '%' || p_search || '%'
        or p.alias ilike '%' || p_search || '%'
        or p.department ilike '%' || p_search || '%')
    ), filtered as (
      select * from base b
      where case p_filter
        when 'online' then b.last_seen > now() - interval '5 minutes'
        when 'suspended' then b.suspended
        when 'reported' then b.rep > 0
        when 'incomplete' then not b.onboarded
        when 'admins' then b.adm
        else true end
    )
    select f.id, f.mail, f.first_name, f.alias, f.gender, f.level, f.faculty, f.department, f.hall,
      f.photos[1], f.verified, f.onboarded, f.suspended, f.adm, f.last_seen, f.created_at, f.rep, f.mat,
      count(*) over ()
    from filtered f
    order by f.rep desc, f.created_at desc
    limit p_limit offset p_offset;
end $$;

create or replace function public.admin_reports(p_status text default 'open')
returns table (
  id uuid, reason text, details text, status text, admin_note text, created_at timestamptz, resolved_at timestamptz,
  reporter_id uuid, reporter_name text, reporter_email text, reporter_photo text,
  reported_id uuid, reported_name text, reported_email text, reported_photo text,
  reported_suspended boolean, reports_against bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
    select r.id, r.reason, r.details, r.status, r.admin_note, r.created_at, r.resolved_at,
      a.id, nullif(a.first_name, ''), ua.email::text, a.photos[1],
      b.id, nullif(b.first_name, ''), ub.email::text, b.photos[1],
      b.suspended, (select count(*) from reports x where x.reported = b.id)
    from reports r
    join profiles a on a.id = r.reporter join auth.users ua on ua.id = a.id
    join profiles b on b.id = r.reported join auth.users ub on ub.id = b.id
    where p_status = 'all' or r.status = p_status
    order by r.created_at desc
    limit 200;
end $$;

create or replace function public.admin_set_suspended(target uuid, value boolean, note text default '')
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if target = auth.uid() then raise exception 'You can''t suspend yourself'; end if;
  if value and exists(select 1 from admins where user_id = target) then raise exception 'Remove admin access before suspending an admin'; end if;
  update profiles set suspended = value where id = target;
  -- also block sign-in / token refresh at the auth layer
  update auth.users set banned_until = case when value then now() + interval '100 years' else null end where id = target;
  insert into admin_actions (admin_id, action, target_user, note)
  values (auth.uid(), case when value then 'suspend' else 'unsuspend' end, target, coalesce(note, ''));
end $$;

create or replace function public.admin_resolve_report(report uuid, outcome text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare who uuid;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if outcome not in ('dismissed','actioned') then raise exception 'bad outcome'; end if;
  update reports set status = outcome, resolved_at = now(), resolved_by = auth.uid(), admin_note = coalesce(note, '')
  where id = report returning reported into who;
  if who is null then raise exception 'report not found'; end if;
  insert into admin_actions (admin_id, action, target_user, target_report, note)
  values (auth.uid(), 'report_' || outcome, who, report, coalesce(note, ''));
end $$;

create or replace function public.admin_grant(p_email text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select id into uid from auth.users where lower(email) = lower(trim(p_email));
  if uid is null then raise exception 'No dorcmeet account uses that email yet'; end if;
  insert into admins (user_id, added_by) values (uid, auth.uid()) on conflict do nothing;
  insert into admin_actions (admin_id, action, target_user) values (auth.uid(), 'grant_admin', uid);
end $$;

create or replace function public.admin_log_hangout_removal(hangout_title text, host uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  insert into admin_actions (admin_id, action, target_user, note) values (auth.uid(), 'remove_hangout', host, hangout_title);
end $$;

revoke execute on function public.is_admin() from anon, public;
revoke execute on function public.is_suspended() from anon, public;
revoke execute on function public.admin_overview() from anon, public;
revoke execute on function public.admin_users(text, text, int, int) from anon, public;
revoke execute on function public.admin_reports(text) from anon, public;
revoke execute on function public.admin_set_suspended(uuid, boolean, text) from anon, public;
revoke execute on function public.admin_resolve_report(uuid, text, text) from anon, public;
revoke execute on function public.admin_grant(text) from anon, public;
revoke execute on function public.admin_log_hangout_removal(text, uuid) from anon, public;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.is_suspended() to authenticated;
grant execute on function public.admin_overview() to authenticated;
grant execute on function public.admin_users(text, text, int, int) to authenticated;
grant execute on function public.admin_reports(text) to authenticated;
grant execute on function public.admin_set_suspended(uuid, boolean, text) to authenticated;
grant execute on function public.admin_resolve_report(uuid, text, text) to authenticated;
grant execute on function public.admin_grant(text) to authenticated;
grant execute on function public.admin_log_hangout_removal(text, uuid) to authenticated;
