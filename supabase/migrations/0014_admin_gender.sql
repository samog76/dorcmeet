-- Admins can correct a student's gender (students can't change it themselves after onboarding,
-- see 0013). Every change is written to the audit log.
create or replace function public.admin_set_gender(target uuid, p_gender text, note text default '')
returns void language plpgsql security definer set search_path = public as $$
declare cur text;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if p_gender not in ('male', 'female') then raise exception 'Unknown gender'; end if;
  select gender into cur from profiles where id = target for update;
  if not found then raise exception 'No such user'; end if;
  if cur is not distinct from p_gender then return; end if;
  update profiles set gender = p_gender where id = target;
  insert into admin_actions (admin_id, action, target_user, note)
  values (auth.uid(), 'gender_set', target,
    coalesce(case cur when 'male' then 'Guy' when 'female' then 'Lady' end, 'Not set') || ' → '
      || case p_gender when 'male' then 'Guy' else 'Lady' end
      || case when coalesce(note, '') <> '' then ' — ' || note else '' end);
end $$;
revoke execute on function public.admin_set_gender(uuid, text, text) from anon, public;
grant execute on function public.admin_set_gender(uuid, text, text) to authenticated;
