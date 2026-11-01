-- 1) Network (IP) blocks. A blocked address can't request sign-in codes, so nobody new can get in
--    from it. Blocks expire (campus Wi-Fi is shared, so a permanent block could lock out everyone on
--    it); admins see how many different emails used an address before blocking it.
create table if not exists public.blocked_ips (
  ip text primary key check (char_length(ip) between 3 and 64),
  note text not null default '',
  blocked_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.blocked_ips enable row level security;
revoke all on public.blocked_ips from anon, authenticated;

create or replace function public.claim_email_send(p_email text, p_hash text, p_ip text)
returns text language plpgsql security definer set search_path = public as $$
declare
  r email_codes;
begin
  -- refused without logging, so a blocked network can't use up the shared daily budget
  if coalesce(p_ip, '') <> '' and exists (select 1 from blocked_ips where ip = p_ip and expires_at > now()) then
    return 'blocked';
  end if;
  if (select count(*) from email_sends where at > now() - interval '24 hours') >= 450 then return 'busy'; end if;
  if coalesce(p_ip, '') <> '' and (select count(*) from email_sends where ip = p_ip and at > now() - interval '1 hour') >= 20 then
    return 'too_many';
  end if;
  insert into email_codes as e (email, code_hash, expires_at, attempts, sent_at, window_start, sends_in_window)
  values (p_email, p_hash, now() + interval '10 minutes', 0, now(), now(), 1)
  on conflict (email) do update set
    code_hash = excluded.code_hash, expires_at = excluded.expires_at, attempts = 0, sent_at = now(),
    window_start = case when e.window_start < now() - interval '1 hour' then now() else e.window_start end,
    sends_in_window = case when e.window_start < now() - interval '1 hour' then 1 else e.sends_in_window + 1 end
  where e.sent_at < now() - interval '55 seconds'
    and (e.window_start < now() - interval '1 hour' or e.sends_in_window < 5)
  returning * into r;
  if r.email is null then
    select * into r from email_codes where email = p_email;
    if r.sent_at > now() - interval '55 seconds' then
      return 'wait:' || ceil(55 - extract(epoch from now() - r.sent_at))::int;
    end if;
    return 'too_many';
  end if;
  insert into email_sends (email, ip) values (p_email, coalesce(p_ip, ''));
  return 'ok';
end $$;

-- the networks a student requested sign-in codes from (last 60 days), and how shared each one is
create or replace function public.admin_user_ips(target uuid)
returns table (ip text, last_used timestamptz, uses int, other_emails int, blocked_until timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare mail text;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select lower(email) into mail from auth.users where id = target;
  return query
    select s.ip, max(s.at), count(*)::int,
      (select count(distinct o.email)::int from email_sends o where o.ip = s.ip and o.email <> mail and o.at > now() - interval '60 days'),
      (select b.expires_at from blocked_ips b where b.ip = s.ip and b.expires_at > now())
    from email_sends s
    where s.email = mail and s.ip <> '' and s.at > now() - interval '60 days'
    group by s.ip
    order by max(s.at) desc
    limit 20;
end $$;

create or replace function public.admin_block_ip(p_ip text, p_days int, target uuid default null, note text default '')
returns timestamptz language plpgsql security definer set search_path = public as $$
declare until timestamptz := now() + make_interval(days => greatest(1, least(coalesce(p_days, 7), 365)));
begin
  if not is_admin() then raise exception 'admin only'; end if;
  insert into blocked_ips (ip, note, blocked_by, expires_at) values (p_ip, coalesce(note, ''), auth.uid(), until)
  on conflict (ip) do update set note = excluded.note, blocked_by = excluded.blocked_by, created_at = now(), expires_at = excluded.expires_at;
  insert into admin_actions (admin_id, action, target_user, note)
  values (auth.uid(), 'ip_blocked', target, p_ip || ' until ' || to_char(until at time zone 'Africa/Lagos', 'DD Mon YYYY')
    || case when coalesce(note, '') <> '' then ' — ' || note else '' end);
  return until;
end $$;

create or replace function public.admin_unblock_ip(p_ip text, target uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  delete from blocked_ips where ip = p_ip;
  insert into admin_actions (admin_id, action, target_user, note) values (auth.uid(), 'ip_unblocked', target, p_ip);
end $$;

revoke execute on function public.admin_user_ips(uuid) from anon, public;
revoke execute on function public.admin_block_ip(text, int, uuid, text) from anon, public;
revoke execute on function public.admin_unblock_ip(text, uuid) from anon, public;
grant execute on function public.admin_user_ips(uuid) to authenticated;
grant execute on function public.admin_block_ip(text, int, uuid, text) to authenticated;
grant execute on function public.admin_unblock_ip(text, uuid) to authenticated;

-- 2) "took a screenshot" notices in chat (sent by the app on computers, where it can tell)
alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text','meetup','call','icebreaker','sticker','screenshot'));

create or replace function public.check_message()
returns trigger language plpgsql set search_path = public as $$
declare src text;
begin
  if new.reply_to is not null and not exists (select 1 from messages where id = new.reply_to and match_id = new.match_id) then
    raise exception 'You can only reply to a message in this chat';
  end if;
  if new.kind = 'sticker' then
    src := new.meta ->> 'src';
    if src is null or not (
      src ~ '^/stickers/[a-z0-9-]+\.webp$'
      or src ~ ('^https://gyokexidsrjekzpicrnq\.supabase\.co/storage/v1/object/public/stickers/' || new.sender_id::text || '/[a-z0-9-]+\.(webp|jpg|png)$')
    ) then
      raise exception 'Unknown sticker';
    end if;
    new.body := 'Sticker';
    new.meta := jsonb_build_object('src', src, 'custom', src like 'https://%');
  end if;
  if new.kind = 'screenshot' then
    new.body := 'Took a screenshot';
    new.meta := '{}'::jsonb;
    new.reply_to := null;
  end if;
  return new;
end $$;
