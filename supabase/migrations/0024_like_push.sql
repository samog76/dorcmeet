-- Someone swiped right on you -> a phone notification that someone is interested, never who (that
-- stays secret unless it's mutual, or the student has Plus). Secret crushes don't notify at all.
-- At most one every 3 hours per student, so a popular profile isn't buzzed on every swipe.
create table if not exists public.like_push_log (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  sent_at timestamptz not null
);
alter table public.like_push_log enable row level security; -- no policies: only this trigger uses it

create or replace function public.notify_like_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  pending int;
begin
  if new.action <> 'like' or (tg_op = 'UPDATE' and old.action = 'like') then return new; end if;
  -- they already answered this person: a yes makes a match (that has its own notification), a no means
  -- they'd never see them in Discover again
  if exists (select 1 from swipes s where s.swiper = new.swiped and s.swiped = new.swiper) then return new; end if;
  if not opposite_gender(new.swiper, new.swiped) or is_blocked(new.swiper, new.swiped) then return new; end if;
  if not exists (select 1 from profiles p where p.id = new.swiped and p.onboarded and not p.suspended) then return new; end if;
  if not exists (select 1 from push_subscriptions where user_id = new.swiped and not disguise) then return new; end if;

  -- claim the 3-hour slot (one row per student, updated only when the last one is older)
  insert into like_push_log as l (user_id, sent_at) values (new.swiped, now())
  on conflict (user_id) do update set sent_at = now() where l.sent_at < now() - interval '3 hours';
  if not found then return new; end if;

  -- same count as their "Wants to connect" page
  select count(*)::int into pending from swipes s join profiles p on p.id = s.swiper
  where s.swiped = new.swiped and s.action = 'like' and p.onboarded and not p.suspended
    and opposite_gender(s.swiper, s.swiped)
    and not exists (select 1 from swipes m where m.swiper = new.swiped and m.swiped = s.swiper)
    and not is_blocked(new.swiped, s.swiper);

  perform net.http_post(
    url := 'https://gyokexidsrjekzpicrnq.supabase.co/functions/v1/push-send',
    body := jsonb_build_object('liked_user', new.swiped, 'pending', greatest(pending, 1)),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret')
    )
  );
  return new;
exception when others then
  -- a notification must never stop the swipe itself
  return new;
end $$;
revoke execute on function public.notify_like_push() from anon, authenticated, public;

drop trigger if exists on_like_push on public.swipes;
create trigger on_like_push after insert or update of action on public.swipes
  for each row execute function public.notify_like_push();
