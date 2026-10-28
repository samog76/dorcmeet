-- dorcmeet Plus: plans, Paystack payments, and the Plus-only features
-- ============ PLANS & PAYMENTS ============
create table public.plans (
  id text primary key,
  name text not null,
  amount_kobo int not null check (amount_kobo >= 10000),
  days int not null check (days > 0),
  sort smallint not null default 0,
  active boolean not null default true
);
alter table public.plans enable row level security;
create policy "plans readable" on public.plans for select to authenticated using (active);
insert into public.plans (id, name, amount_kobo, days, sort) values
  ('weekly', 'Weekly', 50000, 7, 1),
  ('monthly', 'Monthly', 150000, 30, 2);

alter table public.profiles
  add column plus_until timestamptz,
  add column stealth boolean not null default false;

create table public.payments (
  reference text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  plan_id text not null references public.plans(id),
  amount_kobo int not null,
  status text not null default 'pending' check (status in ('pending','success','failed')),
  paid_at timestamptz,
  plus_until timestamptz,
  created_at timestamptz not null default now()
);
create index payments_user_idx on public.payments(user_id, created_at desc);
create index payments_status_idx on public.payments(status, paid_at desc);
alter table public.payments enable row level security;
create policy "own payments" on public.payments for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());

-- plus_until is only ever set by grant_plus; users can't edit it (or verified/suspended)
create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.verified := old.verified;
    new.created_at := old.created_at;
    new.suspended := old.suspended;
    new.plus_until := old.plus_until;
  end if;
  return new;
end $$;

create or replace function public.is_plus(uid uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select plus_until > now() from profiles where id = coalesce(uid, auth.uid())), false);
$$;

-- called only by the billing edge functions (service role) after Paystack confirms the payment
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
  if p_amount < pay.amount_kobo then raise exception 'amount mismatch'; end if;
  select * into pl from plans where id = pay.plan_id;
  update profiles set plus_until = greatest(coalesce(plus_until, now()), now()) + make_interval(days => pl.days)
  where id = pay.user_id
  returning plus_until into new_until;
  update payments set status = 'success', paid_at = now(), plus_until = new_until where reference = p_reference;
  return new_until;
end $$;

-- ============ PLUS FEATURES ============
-- free: 3 crushes, 30 swipes per day (Lagos time); Plus: 10 crushes, no daily cap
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
  if is_suspended() then raise exception 'Your account is suspended'; end if;
  if act not in ('like','pass','crush') then raise exception 'bad action'; end if;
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
      values (least(me,target), greatest(me,target), act = 'crush' or theirs = 'crush')
      on conflict (user_a, user_b) do update set via_crush = matches.via_crush or excluded.via_crush
      returning id into mid;
      return json_build_object('matched', true, 'match_id', mid, 'crush', act = 'crush' and theirs = 'crush');
    end if;
  end if;
  return json_build_object('matched', false);
end $$;

create or replace function public.swipes_left_today()
returns int language sql stable security definer set search_path = public as $$
  select case when is_plus() then -1 else greatest(0, 30 - (
    select count(*)::int from swipes
    where swiper = auth.uid() and created_at >= (date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos')
  )) end;
$$;

-- Discover with Plus filters and stealth: a stealth Plus member only appears to people who already liked them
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
  return query
    select p.* from profiles p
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
    limit p_limit;
end $$;

create or replace function public.discover(p_intent text default null, p_limit int default 30)
returns setof public.profiles language sql stable security definer set search_path = public as $$
  select * from discover_v2(p_intent, p_limit, null, null, null, null);
$$;

-- people who want to connect (likes only; secret crushes stay secret)
create or replace function public.likes_received_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from swipes s join profiles p on p.id = s.swiper
  where s.swiped = auth.uid() and s.action = 'like' and p.onboarded and not p.suspended
    and not exists (select 1 from swipes m where m.swiper = auth.uid() and m.swiped = s.swiper)
    and not is_blocked(auth.uid(), s.swiper);
$$;

create or replace function public.likes_received()
returns setof public.profiles language plpgsql stable security definer set search_path = public as $$
begin
  if not is_plus() then raise exception 'plus_required'; end if;
  return query
    select p.* from swipes s join profiles p on p.id = s.swiper
    where s.swiped = auth.uid() and s.action = 'like' and p.onboarded and not p.suspended
      and not exists (select 1 from swipes m where m.swiper = auth.uid() and m.swiped = s.swiper)
      and not is_blocked(auth.uid(), s.swiper)
    order by s.created_at desc
    limit 100;
end $$;

-- a hint about each pending secret crush, never the name
create or replace function public.crush_hints()
returns table (level smallint, faculty text, since timestamptz) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_plus() then raise exception 'plus_required'; end if;
  return query
    select p.level, p.faculty, s.created_at from swipes s join profiles p on p.id = s.swiper
    where s.swiped = auth.uid() and s.action = 'crush' and not p.suspended
      and not exists (select 1 from matches m where m.user_a = least(s.swiper, s.swiped) and m.user_b = greatest(s.swiper, s.swiped))
      and not is_blocked(s.swiper, s.swiped)
    order by s.created_at desc;
end $$;

-- Plus members may take back a "Not now"
create policy "plus undo pass" on public.swipes for delete to authenticated
  using (swiper = (select auth.uid()) and action = 'pass' and public.is_plus());

-- ============ ADMIN: revenue ============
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
    'plus_active', (select count(*) from profiles where plus_until > now()),
    'revenue_kobo', (select coalesce(sum(amount_kobo), 0) from payments where status = 'success'),
    'revenue_30d_kobo', (select coalesce(sum(amount_kobo), 0) from payments where status = 'success' and paid_at > now() - interval '30 days'),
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

create or replace function public.admin_payments(p_limit int default 100)
returns table (
  reference text, plan_id text, amount_kobo int, status text, paid_at timestamptz, created_at timestamptz,
  plus_until timestamptz, user_id uuid, first_name text, email text, photo text
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
    select y.reference, y.plan_id, y.amount_kobo, y.status, y.paid_at, y.created_at, y.plus_until,
      p.id, p.first_name, u.email::text, p.photos[1]
    from payments y join profiles p on p.id = y.user_id join auth.users u on u.id = p.id
    order by y.created_at desc
    limit p_limit;
end $$;

-- ============ FUNCTION ACCESS ============
revoke execute on function public.grant_plus(text, int) from anon, authenticated, public;
grant execute on function public.grant_plus(text, int) to service_role;
revoke execute on function public.is_plus(uuid) from anon, public;
revoke execute on function public.swipes_left_today() from anon, public;
revoke execute on function public.discover_v2(text, int, smallint, text, text, text) from anon, public;
revoke execute on function public.likes_received_count() from anon, public;
revoke execute on function public.likes_received() from anon, public;
revoke execute on function public.crush_hints() from anon, public;
revoke execute on function public.admin_payments(int) from anon, public;
grant execute on function public.is_plus(uuid) to authenticated;
grant execute on function public.swipes_left_today() to authenticated;
grant execute on function public.discover_v2(text, int, smallint, text, text, text) to authenticated;
grant execute on function public.likes_received_count() to authenticated;
grant execute on function public.likes_received() to authenticated;
grant execute on function public.crush_hints() to authenticated;
grant execute on function public.admin_payments(int) to authenticated;
