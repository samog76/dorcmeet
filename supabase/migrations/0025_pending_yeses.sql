-- "Pending": the people you've said yes to (like or secret crush) who haven't said yes back yet.
-- Only your own swipes, so nothing about anyone else is revealed.
create or replace function public.my_pending()
returns table (id uuid, action text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select s.swiped, s.action, s.created_at
  from swipes s join profiles p on p.id = s.swiped
  where s.swiper = auth.uid() and s.action in ('like', 'crush')
    and p.onboarded and not p.suspended
    and opposite_gender(s.swiper, s.swiped)
    and not is_blocked(s.swiper, s.swiped)
    and not exists (select 1 from matches m where m.user_a = least(s.swiper, s.swiped) and m.user_b = greatest(s.swiper, s.swiped))
  order by s.created_at desc
  limit 200;
$$;
revoke execute on function public.my_pending() from public, anon;
grant execute on function public.my_pending() to authenticated;

-- Take back a yes that hasn't matched: it becomes a pass (they never find out, and they don't come back
-- in Discover). It doesn't hand back a daily swipe; it does free a secret-crush slot.
create or replace function public.take_back_yes(target uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'not authenticated'; end if;
  if exists (select 1 from matches m where m.user_a = least(me, target) and m.user_b = greatest(me, target)) then
    return false;
  end if;
  update swipes set action = 'pass' where swiper = me and swiped = target and action in ('like', 'crush');
  return found;
end $$;
revoke execute on function public.take_back_yes(uuid) from public, anon;
grant execute on function public.take_back_yes(uuid) to authenticated;
