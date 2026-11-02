-- "Delete chat": wipes a conversation's messages for you only. You stay connected, the other person
-- keeps their copy, and new messages show as normal. (Unmatch still deletes it for both of you.)
create table if not exists public.chat_clears (
  user_id uuid not null references public.profiles(id) on delete cascade,
  match_id uuid not null references public.matches(id) on delete cascade,
  cleared_at timestamptz not null default now(),
  primary key (user_id, match_id)
);
alter table public.chat_clears enable row level security;
drop policy if exists "own chat clears" on public.chat_clears;
create policy "own chat clears" on public.chat_clears for select to authenticated using (user_id = (select auth.uid()));

-- messages from before you deleted the chat are hidden from you (realtime follows this too)
create or replace function public.cleared_before(m uuid)
returns timestamptz language sql stable security definer set search_path = public as $$
  select cleared_at from chat_clears where user_id = auth.uid() and match_id = m;
$$;
revoke execute on function public.cleared_before(uuid) from public, anon;
grant execute on function public.cleared_before(uuid) to authenticated;

drop policy if exists "read match messages" on public.messages;
create policy "read match messages" on public.messages for select to authenticated
  using (is_match_member(match_id) and created_at > coalesce(cleared_before(match_id), '-infinity'::timestamptz));

create or replace function public.clear_chat(m uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_match_member(m) then raise exception 'not your chat'; end if;
  insert into chat_clears (user_id, match_id, cleared_at) values (auth.uid(), m, now())
  on conflict (user_id, match_id) do update set cleared_at = now();
  -- nothing left unread in what you deleted
  update messages set read_at = now() where match_id = m and sender_id <> auth.uid() and read_at is null;
end $$;
revoke execute on function public.clear_chat(uuid) from public, anon;
grant execute on function public.clear_chat(uuid) to authenticated;

create or replace function public.inbox_summary()
returns table (match_id uuid, last jsonb, unread integer)
language sql stable security definer set search_path = public as $$
  select m.id,
    (select to_jsonb(x) from messages x where x.match_id = m.id
       and x.created_at > coalesce(cleared_before(m.id), '-infinity'::timestamptz)
     order by x.created_at desc limit 1),
    (select count(*)::int from messages x where x.match_id = m.id and x.sender_id <> auth.uid() and x.read_at is null
       and x.created_at > coalesce(cleared_before(m.id), '-infinity'::timestamptz))
  from matches m
  where auth.uid() in (m.user_a, m.user_b);
$$;
