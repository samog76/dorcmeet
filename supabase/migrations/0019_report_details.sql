-- Reports can carry the reporter's own description of what happened (shown on Admin > Reports).
drop function if exists public.block_user(uuid, text);
create or replace function public.block_user(target uuid, reason text default null, details text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or me = target then return; end if;
  if is_suspended() then raise exception 'Your account is suspended'; end if;
  insert into blocks (blocker, blocked) values (me, target) on conflict do nothing;
  if found and reason is not null then
    insert into reports (reporter, reported, reason, details)
    values (me, target, left(reason, 200), left(btrim(coalesce(details, '')), 1000));
  end if;
  delete from matches where user_a = least(me, target) and user_b = greatest(me, target);
end $$;
revoke execute on function public.block_user(uuid, text, text) from anon, public;
grant execute on function public.block_user(uuid, text, text) to authenticated;
