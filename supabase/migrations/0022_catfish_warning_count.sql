-- The catfish meter also returns how many warnings the dorcmeet team has given someone, and its
-- reason says how many ("Warned 2 times…"), so the count shows on cards and profiles.
drop function if exists public.catfish_meter(uuid[]);
create or replace function public.catfish_meter(ids uuid[])
returns table (id uuid, score int, level text, reasons text[], warnings int)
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
    if warns > 0 then
      s := s - least(50, 25 * warns);
      r := r || ('-Warned ' || case when warns = 1 then 'once' else warns || ' times' end || ' by the dorcmeet team')::text;
    end if;
    if s >= 90 and cardinality(p.photos) >= 2 then r := r || '+Complete profile'::text; end if;
    s := greatest(0, least(100, s));
    id := p.id; score := s; reasons := r; warnings := warns;
    level := case when s >= 75 then 'low' when s >= 45 then 'medium' else 'high' end;
    return next;
  end loop;
end $$;
revoke execute on function public.catfish_meter(uuid[]) from public, anon;
grant execute on function public.catfish_meter(uuid[]) to authenticated;
