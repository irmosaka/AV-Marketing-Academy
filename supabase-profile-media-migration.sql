-- AV Intelligence profile preferences and media storage
alter table public.profiles
  add column if not exists job_title text not null default '',
  add column if not exists department text not null default '',
  add column if not exists avatar_url text,
  add column if not exists theme_preference text not null default 'dark'
    check (theme_preference in ('dark','light','auto'));

revoke update on public.profiles from authenticated;
grant update(display_name,updated_at,job_title,department,avatar_url,theme_preference) on public.profiles to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('portal-media','portal-media',true,5242880,array['image/png','image/jpeg','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists portal_media_upload_own on storage.objects;
drop policy if exists portal_media_update_own on storage.objects;
drop policy if exists portal_media_delete_own on storage.objects;
create policy portal_media_upload_own on storage.objects
for insert to authenticated
with check (bucket_id='portal-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy portal_media_update_own on storage.objects
for update to authenticated
using (bucket_id='portal-media' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='portal-media' and (storage.foldername(name))[1]=auth.uid()::text);
create policy portal_media_delete_own on storage.objects
for delete to authenticated
using (bucket_id='portal-media' and (storage.foldername(name))[1]=auth.uid()::text);
