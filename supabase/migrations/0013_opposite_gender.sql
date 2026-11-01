-- dorcmeet connects guys with ladies only, for every intent (friends, study, fellowship, something more).
-- Enforced here, not just in the app: Discover never shows the same gender, a swipe on the same gender
-- never records or matches, likes/crush counts and hints only count the other gender, and gender
-- can't be changed once a profile is set up (so nobody can flip it to reach the same gender).

-- true when both students have a gender set and they differ
create or replace function public.opposite_gender(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from profiles pa, profiles pb
    where pa.id = a and pb.id = b and pa.gender is not null and pb.gender is not null and pa.gender <> pb.gender
  );
$$;
revoke execute on function public.opposite_gender(uuid, uuid) from public, anon, authenticated;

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
  if me.id is null or me.suspended or me.gender is null then return; end if;
  -- only people who chose "Quietly curious" may browse it
  if p_intent = 'something_more' and not ('something_more' = any(me.intents)) then return; end if;
  return query
    select (public.safe_card(p, me.id)).* from profiles p
    where p.id <> me.id
      and p.onboarded
      and not p.suspended
      and p.gender is not null and p.gender <> me.gender
      and not exists (select 1 from swipes s where s.swiper = me.id and s.swiped = p.id)
      and not is_blocked(me.id, p.id)
      and not (p.stealth and coalesce(p.plus_until > now(), false)
               and not exists (select 1 from swipes s2 where s2.swiper = p.id and s2.swiped = me.id and s2.action in ('like','crush')))
      and (p_intent is null or p_intent = any(p.intents))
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
      and opposite_gender(s.swiper, s.swiped)
      and not exists (select 1 from swipes m where m.swiper = auth.uid() and m.swiped = s.swiper)
      and not is_blocked(auth.uid(), s.swiper)
    order by s.created_at desc
    limit 100;
end $$;

create or replace function public.likes_received_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from swipes s join profiles p on p.id = s.swiper
  where s.swiped = auth.uid() and s.action = 'like' and p.onboarded and not p.suspended
    and opposite_gender(s.swiper, s.swiped)
    and not exists (select 1 from swipes m where m.swiper = auth.uid() and m.swiped = s.swiper)
    and not is_blocked(auth.uid(), s.swiper);
$$;

create or replace function public.crush_count()
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from swipes s
  where s.swiped = auth.uid() and s.action = 'crush'
    and opposite_gender(s.swiper, s.swiped)
    and not exists (select 1 from matches m where m.user_a = least(s.swiper, s.swiped) and m.user_b = greatest(s.swiper, s.swiped))
    and not is_blocked(s.swiper, s.swiped);
$$;

create or replace function public.crush_hints()
returns table (level smallint, faculty text, since timestamptz) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_plus() then raise exception 'plus_required'; end if;
  return query
    select p.level, p.faculty, s.created_at from swipes s join profiles p on p.id = s.swiper
    where s.swiped = auth.uid() and s.action = 'crush' and not p.suspended
      and opposite_gender(s.swiper, s.swiped)
      and not exists (select 1 from matches m where m.user_a = least(s.swiper, s.swiped) and m.user_b = greatest(s.swiper, s.swiped))
      and not is_blocked(s.swiper, s.swiped)
    order by s.created_at desc;
end $$;

-- one swipe at a time per student (the daily and crush limits can't be raced), and a match only
-- counts as a crush when BOTH sides crushed; a swipe on the same gender is ignored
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
  if not opposite_gender(me, target) then return json_build_object('matched', false); end if;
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

-- gender is set once, during onboarding; after that only an admin (via the database) can change it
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
    if old.onboarded and old.gender is not null then new.gender := old.gender; end if;
    mine := 'https://gyokexidsrjekzpicrnq.supabase.co/storage/v1/object/public/photos/' || new.id::text || '/';
    foreach ph in array coalesce(new.photos, '{}') loop
      if left(ph, length(mine)) <> mine then raise exception 'Photos must be uploaded through dorcmeet'; end if;
    end loop;
    if cardinality(new.photos) > 6 then raise exception 'Up to 6 photos'; end if;
  end if;
  return new;
end $$;
