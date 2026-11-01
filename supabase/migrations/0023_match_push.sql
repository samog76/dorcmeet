-- New match -> ask the push-send function to tell the other person ("It's mutual"). The person whose
-- swipe made the match is watching the celebration already, so only the other side is notified.
create or replace function public.notify_match_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare
  actor uuid := auth.uid();
  recipients uuid[];
begin
  recipients := array_remove(array[new.user_a, new.user_b], actor);
  if not exists (select 1 from push_subscriptions where user_id = any(recipients)) then
    return new;
  end if;
  perform net.http_post(
    url := 'https://gyokexidsrjekzpicrnq.supabase.co/functions/v1/push-send',
    body := jsonb_build_object('match_id', new.id, 'notify', to_jsonb(recipients)),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret')
    )
  );
  return new;
end $$;
revoke execute on function public.notify_match_push() from anon, authenticated, public;

drop trigger if exists on_match_push on public.matches;
create trigger on_match_push after insert on public.matches
  for each row execute function public.notify_match_push();
