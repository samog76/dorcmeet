-- Announcements: posters and news that admins post, shown to every student in the app's bell.
-- Students can only read published ones; only admins can write. Images live in the app
-- (/announcements/...) or in the public 'announcements' storage bucket, which only admins upload to.
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 120),
  body text not null default '' check (char_length(body) <= 1500),
  image_url text check (
    image_url is null
    or image_url ~ '^/announcements/[a-z0-9._-]+$'
    or image_url like 'https://gyokexidsrjekzpicrnq.supabase.co/storage/v1/object/public/announcements/%'),
  link_url text check (link_url is null or link_url ~ '^(/app[a-z0-9/_-]*|https://[^\s]+)$'),
  pinned boolean not null default false,
  published boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists announcements_feed_idx on public.announcements (pinned desc, created_at desc);
alter table public.announcements enable row level security;

drop policy if exists "read announcements" on public.announcements;
create policy "read announcements" on public.announcements for select to authenticated
  using (published or public.is_admin());
drop policy if exists "admins write announcements" on public.announcements;
create policy "admins write announcements" on public.announcements for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
revoke all on public.announcements from anon;
grant select, insert, update, delete on public.announcements to authenticated;

-- an admin's own id is stamped on what they post
create or replace function public.stamp_announcement()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now(); end if;
  if tg_op = 'UPDATE' then new.created_by := old.created_by; new.created_at := old.created_at; end if;
  return new;
end $$;
drop trigger if exists stamp_announcement on public.announcements;
create trigger stamp_announcement before insert or update on public.announcements
  for each row execute function public.stamp_announcement();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('announcements', 'announcements', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;
drop policy if exists "admins upload announcement images" on storage.objects;
create policy "admins upload announcement images" on storage.objects for insert to authenticated
  with check (bucket_id = 'announcements' and public.is_admin());
drop policy if exists "admins delete announcement images" on storage.objects;
create policy "admins delete announcement images" on storage.objects for delete to authenticated
  using (bucket_id = 'announcements' and public.is_admin());

-- the first few, with the launch posters (shipped with the app in /announcements/)
insert into public.announcements (title, body, image_url, link_url)
select * from (values
  ('Welcome to dorcmeet 👋', 'Campus life is loud. Your connections don’t have to be. A quiet way for Babcock students to meet: friends, study buddies, fellowship, maybe more.', '/announcements/welcome.jpg', '/app/guide'),
  ('Someone looking? Double-tap.', 'Tap the dorcmeet logo twice and the app turns into a plain study planner. Press and hold the title to come back.', '/announcements/quick-hide.jpg', null),
  ('Just a reminder 🤍', 'dorcmeet is purely for Babcock students to have fun, interact and connect with one another. No tracking, no monitoring, no funny business.', '/announcements/reminder.jpg', null),
  ('Add your photo 📸', 'It’s easier to say hi to a face. Add a photo so people know who they’re connecting with, and get more matches. Shy? Turn on “Blur my photos” and people only see you clearly once you connect.', '/announcements/add-photo.jpg', '/app/me')
) v(title, body, image_url, link_url)
where not exists (select 1 from public.announcements);

-- the seed rows went in at the same instant; space them so the newest poster is first
-- (the stamp trigger keeps created_at fixed on update, so it's paused for this)
alter table public.announcements disable trigger stamp_announcement;
update public.announcements set created_at = now() - interval '3 hours' where image_url = '/announcements/welcome.jpg';
update public.announcements set created_at = now() - interval '2 hours' where image_url = '/announcements/quick-hide.jpg';
update public.announcements set created_at = now() - interval '1 hour' where image_url = '/announcements/reminder.jpg';
alter table public.announcements enable trigger stamp_announcement;
