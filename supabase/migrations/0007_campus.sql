-- Babcock has two campuses: the main one at Ilishan-Remo and Iperu-Remo (Law & Security Studies).
-- Asked during onboarding; null for accounts made before we asked.
alter table public.profiles
  add column campus text check (campus in ('main', 'iperu'));

