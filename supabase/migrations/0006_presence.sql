-- Campus map presence: which campus place a user is nearest, shared with their connections.
-- Only a place id is stored (e.g. 'library', 'campus' for "around campus", 'off' for off campus);
-- exact coordinates never reach the server. Live coordinates stay in Precision Find (peer-to-peer).
create table public.campus_presence (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  place_id text not null check (place_id ~ '^[a-z0-9_-]{2,40}$'),
  updated_at timestamptz not null default now()
);

alter table public.campus_presence enable row level security;

-- connections see each other's spot for two hours after the last update; blocked pairs never do
create policy "presence: own or connections" on public.campus_presence for select to authenticated
  using (
    user_id = auth.uid()
    or (
      updated_at > now() - interval '2 hours'
      and public.are_matched(auth.uid(), user_id)
      and not public.is_blocked(auth.uid(), user_id)
    )
  );
create policy "presence: insert own" on public.campus_presence for insert to authenticated with check (user_id = auth.uid());
create policy "presence: update own" on public.campus_presence for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "presence: delete own" on public.campus_presence for delete to authenticated using (user_id = auth.uid());

-- the server clock stamps every write, so a client can't make a stale spot look fresh
create or replace function public.stamp_presence()
returns trigger language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger campus_presence_stamp before insert or update on public.campus_presence
  for each row execute function public.stamp_presence();
