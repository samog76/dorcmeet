-- dorcmeet initial schema
-- ============ PROFILES ============
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '',
  alias text not null default '',
  bio text not null default '',
  gender text check (gender in ('male','female')),
  interested_in text not null default 'everyone' check (interested_in in ('male','female','everyone')),
  birth_year smallint,
  level smallint check (level in (100,200,300,400,500,600,700)),
  faculty text,
  department text,
  hall text,
  intents text[] not null default '{friends}',
  interests text[] not null default '{}',
  prompts jsonb not null default '[]'::jsonb,
  photos text[] not null default '{}',
  verified boolean not null default false,
  blur_photos boolean not null default false,
  sabbath_mode boolean not null default true,
  onboarded boolean not null default false,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.swipes (
  swiper uuid not null references public.profiles(id) on delete cascade,
  swiped uuid not null references public.profiles(id) on delete cascade,
  action text not null check (action in ('like','pass','crush')),
  created_at timestamptz not null default now(),
  primary key (swiper, swiped),
  check (swiper <> swiped)
);
create index swipes_swiped_idx on public.swipes(swiped);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  via_crush boolean not null default false,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check (user_a < user_b),
  unique (user_a, user_b)
);
create index matches_b_idx on public.matches(user_b);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'text' check (kind in ('text','meetup','call','icebreaker')),
  body text not null check (char_length(body) between 1 and 2000),
  meta jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index messages_match_idx on public.messages(match_id, created_at);

create table public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid not null references public.profiles(id) on delete cascade,
  reported uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  details text not null default '',
  created_at timestamptz not null default now()
);

create table public.hangouts (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  description text not null default '',
  category text not null default 'study' check (category in ('study','fellowship','food','sports','chill','creative')),
  spot text not null,
  starts_at timestamptz not null,
  capacity smallint not null default 6 check (capacity between 2 and 50),
  created_at timestamptz not null default now()
);
create index hangouts_starts_idx on public.hangouts(starts_at);

create table public.hangout_members (
  hangout_id uuid not null references public.hangouts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (hangout_id, user_id)
);

-- ============ HELPERS ============
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;

create or replace function public.is_match_member(m uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from matches where id = m and auth.uid() in (user_a, user_b));
$$;

create or replace function public.are_matched(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists(select 1 from matches where user_a = least(a,b) and user_b = greatest(a,b));
$$;

-- only Babcock University addresses (babcock.edu.ng or a subdomain) may sign up
create or replace function public.enforce_babcock_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.email, '') !~* '^[^[:space:]@]+@([a-z0-9-]+\.)*babcock\.edu\.ng$' then
    raise exception 'Only Babcock University email addresses can join dorcmeet';
  end if;
  return new;
end $$;
create trigger enforce_babcock_email before insert or update of email on auth.users
  for each row execute function public.enforce_babcock_email();

-- new auth user -> profile
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- every account is a Babcock address that proved ownership with an emailed code
  insert into public.profiles (id, first_name, verified)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'first_name', ''), 30), true);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- accounts created before this migration ran
insert into public.profiles (id, verified)
select id, true from auth.users
on conflict (id) do nothing;

-- users can't change server-managed profile columns
create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.verified := old.verified;
    new.created_at := old.created_at;
  end if;
  return new;
end $$;
create trigger protect_profile_columns before update on public.profiles
  for each row execute function public.protect_profile_columns();

-- bump match on new message
create or replace function public.touch_match()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update matches set last_message_at = new.created_at where id = new.match_id;
  return new;
end $$;
create trigger on_message_created after insert on public.messages
  for each row execute function public.touch_match();

-- ============ RPCs ============
create or replace function public.swipe(target uuid, act text)
returns json language plpgsql security definer set search_path = public as $$
declare
  me uuid := auth.uid();
  theirs text;
  mid uuid;
  crushes int;
begin
  if me is null then raise exception 'not authenticated'; end if;
  if act not in ('like','pass','crush') then raise exception 'bad action'; end if;
  if is_blocked(me, target) then return json_build_object('matched', false); end if;
  if act = 'crush' then
    select count(*) into crushes from swipes where swiper = me and action = 'crush'
      and not exists (select 1 from matches where user_a = least(me, swiped) and user_b = greatest(me, swiped));
    if crushes >= 3 then raise exception 'You can only hold 3 secret crushes at a time'; end if;
  end if;

  insert into swipes (swiper, swiped, action) values (me, target, act)
  on conflict (swiper, swiped) do update set action = excluded.action, created_at = now();

  if act in ('like','crush') then
    select action into theirs from swipes where swiper = target and swiped = me;
    if theirs in ('like','crush') then
      insert into matches (user_a, user_b, via_crush)
      values (least(me,target), greatest(me,target), act = 'crush' or theirs = 'crush')
      on conflict (user_a, user_b) do update set via_crush = matches.via_crush or excluded.via_crush
      returning id into mid;
      return json_build_object('matched', true, 'match_id', mid, 'crush', act = 'crush' and theirs = 'crush');
    end if;
  end if;
  return json_build_object('matched', false);
end $$;

create or replace function public.discover(p_intent text default null, p_limit int default 30)
returns setof public.profiles language plpgsql stable security definer set search_path = public as $$
declare
  me public.profiles;
begin
  select * into me from profiles where id = auth.uid();
  if me.id is null then return; end if;
  return query
    select p.* from profiles p
    where p.id <> me.id
      and p.onboarded
      and not exists (select 1 from swipes s where s.swiper = me.id and s.swiped = p.id)
      and not is_blocked(me.id, p.id)
      and (p_intent is null or p_intent = any(p.intents))
      and (
        coalesce(p_intent, '') <> 'something_more'
        or ((me.interested_in = 'everyone' or me.interested_in = p.gender)
            and (p.interested_in = 'everyone' or p.interested_in = me.gender))
      )
    order by (p.last_seen > now() - interval '1 day') desc,
             cardinality(array(select unnest(p.interests) intersect select unnest(me.interests))) desc,
             p.created_at desc
    limit p_limit;
end $$;

create or replace function public.crush_count()
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int from swipes s
  where s.swiped = auth.uid() and s.action = 'crush'
    and not exists (select 1 from matches m where m.user_a = least(s.swiper, s.swiped) and m.user_b = greatest(s.swiper, s.swiped))
    and not is_blocked(s.swiper, s.swiped);
$$;

create or replace function public.mark_read(m uuid)
returns void language sql security definer set search_path = public as $$
  update messages set read_at = now()
  where match_id = m and sender_id <> auth.uid() and read_at is null and is_match_member(m);
$$;

create or replace function public.block_user(target uuid, reason text default null)
returns void language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null or me = target then return; end if;
  insert into blocks (blocker, blocked) values (me, target) on conflict do nothing;
  if reason is not null then
    insert into reports (reporter, reported, reason) values (me, target, reason);
  end if;
end $$;

-- ============ RLS ============
alter table public.profiles enable row level security;
alter table public.swipes enable row level security;
alter table public.matches enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.reports enable row level security;
alter table public.hangouts enable row level security;
alter table public.hangout_members enable row level security;

create policy "profiles readable unless blocked" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or not public.is_blocked((select auth.uid()), id));
create policy "update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "read own swipes" on public.swipes for select to authenticated
  using (swiper = (select auth.uid()));

create policy "read own matches" on public.matches for select to authenticated
  using ((select auth.uid()) in (user_a, user_b));
create policy "unmatch" on public.matches for delete to authenticated
  using ((select auth.uid()) in (user_a, user_b));

create policy "read match messages" on public.messages for select to authenticated
  using (public.is_match_member(match_id));
create policy "send match messages" on public.messages for insert to authenticated
  with check (sender_id = (select auth.uid()) and public.is_match_member(match_id));

create policy "read own blocks" on public.blocks for select to authenticated
  using (blocker = (select auth.uid()));
create policy "unblock" on public.blocks for delete to authenticated
  using (blocker = (select auth.uid()));

create policy "file reports" on public.reports for insert to authenticated
  with check (reporter = (select auth.uid()));

create policy "read hangouts" on public.hangouts for select to authenticated using (true);
create policy "host hangouts" on public.hangouts for insert to authenticated
  with check (host_id = (select auth.uid()));
create policy "edit own hangouts" on public.hangouts for update to authenticated
  using (host_id = (select auth.uid())) with check (host_id = (select auth.uid()));
create policy "delete own hangouts" on public.hangouts for delete to authenticated
  using (host_id = (select auth.uid()));

create policy "read hangout members" on public.hangout_members for select to authenticated using (true);
create policy "join hangouts" on public.hangout_members for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "leave hangouts" on public.hangout_members for delete to authenticated
  using (user_id = (select auth.uid()));

-- ============ FUNCTION ACCESS ============
-- signed-out visitors can't call anything; trigger functions aren't callable as RPCs
revoke execute on function public.swipe(uuid, text) from anon, public;
revoke execute on function public.discover(text, int) from anon, public;
revoke execute on function public.crush_count() from anon, public;
revoke execute on function public.mark_read(uuid) from anon, public;
revoke execute on function public.block_user(uuid, text) from anon, public;
revoke execute on function public.is_blocked(uuid, uuid) from anon, public;
revoke execute on function public.is_match_member(uuid) from anon, public;
revoke execute on function public.are_matched(uuid, uuid) from anon, public;
revoke execute on function public.handle_new_user() from anon, authenticated, public;
revoke execute on function public.enforce_babcock_email() from anon, authenticated, public;
revoke execute on function public.touch_match() from anon, authenticated, public;
grant execute on function public.swipe(uuid, text) to authenticated;
grant execute on function public.discover(text, int) to authenticated;
grant execute on function public.crush_count() to authenticated;
grant execute on function public.mark_read(uuid) to authenticated;
grant execute on function public.block_user(uuid, text) to authenticated;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;
grant execute on function public.is_match_member(uuid) to authenticated;
grant execute on function public.are_matched(uuid, uuid) to authenticated;

-- ============ REALTIME ============
alter publication supabase_realtime add table public.messages, public.matches;

-- private broadcast channels: "match:<id>" for a matched pair, "user:<id>" for a personal ring channel
create policy "match channel read" on realtime.messages for select to authenticated
  using (
    (realtime.topic() like 'match:%' and public.is_match_member(nullif(split_part(realtime.topic(), ':', 2), '')::uuid))
    or realtime.topic() = 'user:' || (select auth.uid())::text
  );
create policy "match channel write" on realtime.messages for insert to authenticated
  with check (
    (realtime.topic() like 'match:%' and public.is_match_member(nullif(split_part(realtime.topic(), ':', 2), '')::uuid))
    or (realtime.topic() like 'user:%' and public.are_matched((select auth.uid()), nullif(split_part(realtime.topic(), ':', 2), '')::uuid))
    or realtime.topic() = 'user:' || (select auth.uid())::text
  );

-- ============ STORAGE ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "upload own photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "update own photos" on storage.objects for update to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "delete own photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
