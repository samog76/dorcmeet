-- Warnings: an admin warns a reported student; the student sees it the next time they open the app
-- and has to acknowledge it. Repeated reports after a warning are what lead to suspension.
create table if not exists public.warnings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null default '' check (char_length(reason) <= 200),
  message text not null check (char_length(message) between 1 and 1000),
  report_id uuid references public.reports(id) on delete set null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  seen_at timestamptz
);
create index if not exists warnings_user_idx on public.warnings(user_id, created_at desc);
alter table public.warnings enable row level security;
drop policy if exists "read own warnings" on public.warnings;
create policy "read own warnings" on public.warnings for select to authenticated
  using (user_id = (select auth.uid()) or public.is_admin());
revoke all on public.warnings from anon;
grant select on public.warnings to authenticated;

-- an admin warns a student (optionally closing the report it came from)
create or replace function public.admin_warn(target uuid, p_message text, p_reason text default '', p_report uuid default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare wid uuid;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if coalesce(btrim(p_message), '') = '' then raise exception 'Write the warning first'; end if;
  insert into warnings (user_id, reason, message, report_id, created_by)
  values (target, left(coalesce(p_reason, ''), 200), left(btrim(p_message), 1000), p_report, auth.uid())
  returning id into wid;
  if p_report is not null then
    update reports set status = 'actioned', resolved_at = now(), resolved_by = auth.uid(),
      admin_note = left('Warned: ' || btrim(p_message), 200)
    where id = p_report and status = 'open';
  end if;
  insert into admin_actions (admin_id, action, target_user, target_report, note)
  values (auth.uid(), 'warned', target, p_report, left(coalesce(nullif(p_reason, ''), 'Warning') || ' — ' || btrim(p_message), 300));
  return wid;
end $$;

-- the student acknowledges a warning ("I understand")
create or replace function public.ack_warning(p_id uuid)
returns void language sql security definer set search_path = public as $$
  update warnings set seen_at = now() where id = p_id and user_id = auth.uid() and seen_at is null;
$$;

revoke execute on function public.admin_warn(uuid, text, text, uuid) from anon, public;
revoke execute on function public.ack_warning(uuid) from anon, public;
grant execute on function public.admin_warn(uuid, text, text, uuid) to authenticated;
grant execute on function public.ack_warning(uuid) to authenticated;
