-- When an announcement was sent as a phone notification, so the same post is never pushed twice.
-- Only the push-send edge function (service role) sets it; the admin app just reads it.
alter table public.announcements add column if not exists pushed_at timestamptz;

create or replace function public.stamp_announcement()
returns trigger language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := auth.uid(); new.created_at := now(); new.pushed_at := null; end if;
  if tg_op = 'UPDATE' then
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    if current_user in ('authenticated', 'anon') then new.pushed_at := old.pushed_at; end if;
  end if;
  return new;
end $$;
