-- Admin: see each student's plan, and change it by hand (comp a month, fix a payment, end Plus).
-- Manual changes are stored as ₦0 payments marked granted_by, so history and revenue stay honest.
alter table public.payments
  alter column plan_id drop not null,
  add column granted_by uuid references public.profiles(id) on delete set null;

drop function if exists public.admin_users(text, text, int, int);
create function public.admin_users(p_search text default '', p_filter text default 'all', p_limit int default 50, p_offset int default 0)
returns table (
  id uuid, email text, first_name text, alias text, gender text, level smallint, faculty text, department text,
  hall text, photo text, verified boolean, onboarded boolean, suspended boolean, is_admin boolean,
  last_seen timestamptz, created_at timestamptz, reports_against bigint, matches bigint,
  plus_until timestamptz, plan text, plan_by_admin boolean, renew_status text, total bigint
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
    with base as (
      select p.*, u.email::text as mail,
        (select count(*) from reports r where r.reported = p.id) as rep,
        (select count(*) from matches m where p.id in (m.user_a, m.user_b)) as mat,
        exists(select 1 from admins a where a.user_id = p.id) as adm,
        last_pay.plan_id as last_plan, last_pay.granted_by is not null as last_by_admin,
        s.status as sub_status
      from profiles p join auth.users u on u.id = p.id
      left join lateral (
        select y.plan_id, y.granted_by from payments y
        where y.user_id = p.id and y.status = 'success' order by y.paid_at desc nulls last limit 1
      ) last_pay on true
      left join subscriptions s on s.user_id = p.id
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
        when 'plus' then b.plus_until > now()
        when 'free' then b.plus_until is null or b.plus_until <= now()
        when 'auto' then b.sub_status in ('active', 'attention', 'non-renewing')
        else true end
    )
    select f.id, f.mail, f.first_name, f.alias, f.gender, f.level, f.faculty, f.department, f.hall,
      f.photos[1], f.verified, f.onboarded, f.suspended, f.adm, f.last_seen, f.created_at, f.rep, f.mat,
      f.plus_until,
      case when f.plus_until > now() then coalesce(f.last_plan, 'custom') else 'free' end,
      f.plus_until > now() and coalesce(f.last_by_admin, false),
      f.sub_status,
      count(*) over ()
    from filtered f
    order by f.rep desc, f.created_at desc
    limit p_limit offset p_offset;
end $$;

-- p_plan: 'free' ends Plus now; 'weekly' / 'monthly' add 7 / 30 days (like a purchase);
-- 'custom' sets Plus to end exactly at p_until.
create or replace function public.admin_set_plus(target uuid, p_plan text, p_until timestamptz default null, note text default '')
returns timestamptz language plpgsql security definer set search_path = public as $$
declare
  cur timestamptz;
  new_until timestamptz;
  pl plans;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select plus_until into cur from profiles where id = target for update;
  if not found then raise exception 'No such user'; end if;

  if p_plan = 'free' then
    update profiles set plus_until = now() where id = target;
    insert into admin_actions (admin_id, action, target_user, note)
    values (auth.uid(), 'plus_removed', target, coalesce(note, ''));
    return null;
  elsif p_plan in ('weekly', 'monthly') then
    select * into pl from plans where id = p_plan;
    new_until := greatest(coalesce(cur, now()), now()) + make_interval(days => pl.days);
  elsif p_plan = 'custom' then
    if p_until is null or p_until <= now() then raise exception 'Pick an end date in the future'; end if;
    new_until := p_until;
  else
    raise exception 'Unknown plan';
  end if;

  update profiles set plus_until = new_until where id = target;
  insert into payments (reference, user_id, plan_id, amount_kobo, status, paid_at, plus_until, granted_by)
  values ('admin_' || replace(gen_random_uuid()::text, '-', ''), target, nullif(p_plan, 'custom'), 0, 'success', now(), new_until, auth.uid());
  insert into admin_actions (admin_id, action, target_user, note)
  values (auth.uid(), 'plus_set', target,
    initcap(p_plan) || ' · Plus until ' || to_char(new_until at time zone 'Africa/Lagos', 'DD Mon YYYY')
      || case when coalesce(note, '') <> '' then ' — ' || note else '' end);
  return new_until;
end $$;

drop function if exists public.admin_payments(int);
create function public.admin_payments(p_limit int default 100)
returns table (
  reference text, plan_id text, amount_kobo int, status text, paid_at timestamptz, created_at timestamptz,
  plus_until timestamptz, user_id uuid, first_name text, email text, photo text, by_admin boolean
) language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return query
    select y.reference, y.plan_id, y.amount_kobo, y.status, y.paid_at, y.created_at, y.plus_until,
      p.id, p.first_name, u.email::text, p.photos[1], y.granted_by is not null
    from payments y join profiles p on p.id = y.user_id join auth.users u on u.id = p.id
    order by y.created_at desc
    limit p_limit;
end $$;

revoke execute on function public.admin_users(text, text, int, int) from anon, public;
revoke execute on function public.admin_set_plus(uuid, text, timestamptz, text) from anon, public;
revoke execute on function public.admin_payments(int) from anon, public;
grant execute on function public.admin_users(text, text, int, int) to authenticated;
grant execute on function public.admin_set_plus(uuid, text, timestamptz, text) to authenticated;
grant execute on function public.admin_payments(int) to authenticated;
