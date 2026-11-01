-- Chat: reply to a specific message, and stickers (dorcmeet's own pack, or a student's own uploads).
--  * reply_to must point at a message in the same chat (checked here, so a quote can't be faked)
--  * a sticker's image must be one of the app's pack (/stickers/<name>.webp) or an upload in the
--    sender's own folder of the 'stickers' bucket
alter table public.messages add column if not exists reply_to uuid references public.messages(id) on delete set null;

alter table public.messages drop constraint if exists messages_kind_check;
alter table public.messages add constraint messages_kind_check check (kind in ('text','meetup','call','icebreaker','sticker'));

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
  return new;
end $$;
drop trigger if exists check_message on public.messages;
create trigger check_message before insert on public.messages
  for each row execute function public.check_message();

-- the app may now set reply_to when sending
revoke insert on public.messages from authenticated;
grant insert (match_id, sender_id, kind, body, meta, reply_to) on public.messages to authenticated;

-- each student's own stickers: a public bucket (so the other person can see them), one folder each
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stickers', 'stickers', true, 1048576, array['image/webp','image/png','image/jpeg'])
on conflict (id) do nothing;
drop policy if exists "list own stickers" on storage.objects;
create policy "list own stickers" on storage.objects for select to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "upload own stickers" on storage.objects;
create policy "upload own stickers" on storage.objects for insert to authenticated
  with check (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text and not public.is_suspended());
drop policy if exists "delete own stickers" on storage.objects;
create policy "delete own stickers" on storage.objects for delete to authenticated
  using (bucket_id = 'stickers' and (storage.foldername(name))[1] = (select auth.uid())::text);
