-- Inbox: each of my chats' newest message and unread count (the app used to read one shared window of
-- 500 messages, so quieter chats lost their last message and badge once busy chats filled it).
create or replace function public.inbox_summary()
returns table (match_id uuid, last jsonb, unread int)
language sql stable security definer set search_path = public as $$
  select m.id,
    (select to_jsonb(x) from messages x where x.match_id = m.id order by x.created_at desc limit 1),
    (select count(*)::int from messages x where x.match_id = m.id and x.sender_id <> auth.uid() and x.read_at is null)
  from matches m
  where auth.uid() in (m.user_a, m.user_b);
$$;
revoke execute on function public.inbox_summary() from public, anon;
grant execute on function public.inbox_summary() to authenticated;
create index if not exists messages_match_created_idx on public.messages(match_id, created_at desc);

-- sign-up addresses: plain student mailboxes only (no "+tag" aliases of one inbox, quotes or unicode)
create or replace function public.enforce_babcock_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.email, '') !~ '^[a-z0-9]([a-z0-9._-]{0,62}[a-z0-9])?@student\.babcock\.edu\.ng$' then
    raise exception 'Only Babcock student email addresses (@student.babcock.edu.ng) can join dorcmeet';
  end if;
  return new;
end $$;
