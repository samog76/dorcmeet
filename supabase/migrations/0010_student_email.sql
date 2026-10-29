-- sign-up is for students: only …@student.babcock.edu.ng (staff addresses on babcock.edu.ng are refused)
create or replace function public.enforce_babcock_email()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.email, '') !~* '^[^[:space:]@]+@student\.babcock\.edu\.ng$' then
    raise exception 'Only Babcock student email addresses (@student.babcock.edu.ng) can join dorcmeet';
  end if;
  return new;
end $$;
