-- Web Push for new messages and calls.
-- VAPID keys and the webhook secret live in Supabase Vault (vapid_public, vapid_private, push_hook_secret).
create extension if not exists pg_net with schema extensions;

create table public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  show_preview boolean not null default false,   -- private by default: "You have a new message"
  disguise boolean not null default false,       -- installed with the Planner icon: notifications look like notes
  user_agent text not null default '',
  created_at timestamptz not null default now(),
  last_sent_at timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);
alter table public.push_subscriptions enable row level security;
create policy "read own push subscriptions" on public.push_subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy "update own push subscriptions" on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove own push subscriptions" on public.push_subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- a device belongs to whoever is signed in on it now, so re-subscribing moves the endpoint to this account
create or replace function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_show_preview boolean, p_disguise boolean, p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_endpoint !~ '^https://' then raise exception 'bad endpoint'; end if;
  insert into push_subscriptions (endpoint, user_id, p256dh, auth, show_preview, disguise, user_agent)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, p_show_preview, p_disguise, left(coalesce(p_user_agent, ''), 300))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    show_preview = excluded.show_preview, disguise = excluded.disguise, user_agent = excluded.user_agent;
end $$;

-- edge functions (service role) read the push keys from Vault through this
create or replace function public.push_config()
returns json language sql stable security definer set search_path = public as $$
  select json_object_agg(name, decrypted_secret) from vault.decrypted_secrets
  where name in ('vapid_public', 'vapid_private', 'push_hook_secret');
$$;

-- new message -> ask the push-send function to notify the other person (only if they have a device registered)
create or replace function public.notify_push()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare recipient uuid;
begin
  select case when m.user_a = new.sender_id then m.user_b else m.user_a end into recipient
  from matches m where m.id = new.match_id;
  if recipient is null or not exists (select 1 from push_subscriptions where user_id = recipient) then
    return new;
  end if;
  perform net.http_post(
    url := 'https://gyokexidsrjekzpicrnq.supabase.co/functions/v1/push-send',
    body := jsonb_build_object('message_id', new.id),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-hook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_hook_secret')
    )
  );
  return new;
end $$;
create trigger on_message_push after insert on public.messages
  for each row execute function public.notify_push();

revoke execute on function public.push_config() from anon, authenticated, public;
grant execute on function public.push_config() to service_role;
revoke execute on function public.notify_push() from anon, authenticated, public;
revoke execute on function public.save_push_subscription(text, text, text, boolean, boolean, text) from anon, public;
grant execute on function public.save_push_subscription(text, text, text, boolean, boolean, text) to authenticated;
