-- 1) Photos show before matching. The "blur my photos" option is retired: every blur is switched off,
--    cards always carry photos, and the column can't be switched back on from the app.
update public.profiles set blur_photos = false where blur_photos;

create or replace function public.safe_card(p public.profiles, viewer uuid)
returns public.profiles language plpgsql stable security definer set search_path = public as $$
declare
  me_curious boolean := exists(select 1 from profiles where id = viewer and 'something_more' = any(intents));
  connected boolean := exists(select 1 from matches where user_a = least(viewer, p.id) and user_b = greatest(viewer, p.id));
begin
  if p.id = viewer or connected then return p; end if;
  p.interested_in := null;
  p.gender := null;
  p.stealth := false;
  p.plus_until := null;
  p.suspended := false;
  if not me_curious then p.intents := array_remove(p.intents, 'something_more'); end if;
  return p;
end $$;
revoke execute on function public.safe_card(public.profiles, uuid) from public, anon, authenticated;

create or replace function public.protect_profile_columns()
returns trigger language plpgsql set search_path = public as $$
declare
  ph text;
  mine text;
begin
  if current_user in ('authenticated', 'anon') then
    new.id := old.id;
    new.verified := old.verified;
    new.created_at := old.created_at;
    new.suspended := old.suspended;
    new.plus_until := old.plus_until;
    new.last_seen := least(new.last_seen, now());
    new.blur_photos := false;
    if old.onboarded and old.gender is not null then new.gender := old.gender; end if;
    mine := 'https://gyokexidsrjekzpicrnq.supabase.co/storage/v1/object/public/photos/' || new.id::text || '/';
    foreach ph in array coalesce(new.photos, '{}') loop
      if left(ph, length(mine)) <> mine then raise exception 'Photos must be uploaded through dorcmeet'; end if;
    end loop;
    if cardinality(new.photos) > 6 then raise exception 'Up to 6 photos'; end if;
  end if;
  return new;
end $$;

-- 2) Catfish meter: how genuine a profile looks, from things anyone can check plus moderation signals.
--    Score starts at 100. Reports only count once two or more different students have reported the
--    same person (one grudge can't sink someone); warnings from the dorcmeet team count fully.
--    reasons: '+…' is in their favour, '-…' counts against them.
create or replace function public.catfish_meter(ids uuid[])
returns table (id uuid, score int, level text, reasons text[])
language plpgsql stable security definer set search_path = public as $$
declare
  p profiles;
  s int;
  r text[];
  reporters int;
  warns int;
begin
  if auth.uid() is null then return; end if;
  for p in select * from profiles pr where pr.id = any(ids[1:60]) and pr.onboarded loop
    s := 100;
    r := array['+Verified Babcock student email'];
    if cardinality(p.photos) = 0 then s := s - 40; r := r || '-No photos'::text;
    elsif cardinality(p.photos) = 1 then s := s - 10; r := r || '-Only one photo'::text;
    else r := r || '+Has several photos'::text; end if;
    if coalesce(btrim(p.bio), '') = '' then s := s - 10; r := r || '-No bio'::text; end if;
    if cardinality(p.interests) < 3 then s := s - 10; r := r || '-Few interests'::text; end if;
    if p.level is null or coalesce(p.department, '') = '' then s := s - 10; r := r || '-Level or department missing'::text; end if;
    if coalesce(p.hall, '') = '' then s := s - 5; r := r || '-Hall missing'::text; end if;
    if jsonb_array_length(coalesce(p.prompts, '[]'::jsonb)) = 0 then s := s - 5; r := r || '-No prompts answered'::text; end if;
    if p.created_at > now() - interval '2 days' then s := s - 10; r := r || '-New account'::text; end if;
    select count(distinct reporter) into reporters from reports where reported = p.id and created_at > now() - interval '90 days' and status <> 'dismissed';
    if reporters >= 3 then s := s - 25; r := r || '-Reported by several students'::text;
    elsif reporters = 2 then s := s - 15; r := r || '-Reported by more than one student'::text; end if;
    select count(*) into warns from warnings w where w.user_id = p.id;
    if warns > 0 then s := s - least(50, 25 * warns); r := r || '-Warned by the dorcmeet team'::text; end if;
    if s >= 90 and cardinality(p.photos) >= 2 then r := r || '+Complete profile'::text; end if;
    s := greatest(0, least(100, s));
    id := p.id; score := s; reasons := r;
    level := case when s >= 75 then 'low' when s >= 45 then 'medium' else 'high' end;
    return next;
  end loop;
end $$;
revoke execute on function public.catfish_meter(uuid[]) from public, anon;
grant execute on function public.catfish_meter(uuid[]) to authenticated;
