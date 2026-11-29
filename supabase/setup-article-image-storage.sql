-- AV Intelligence: private article image storage
-- Run once in Supabase SQL Editor. Re-runnable.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values (
 'article-images',
 'article-images',
 true,
 12582912,
 array['image/png','image/jpeg','image/webp','image/svg+xml']
)
on conflict (id) do update set
 public = true,
 file_size_limit = excluded.file_size_limit,
 allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists article_images_staff_upload on storage.objects;
drop policy if exists article_images_public_read on storage.objects;
drop policy if exists article_images_owner_delete on storage.objects;

create policy article_images_staff_upload on storage.objects
for insert to authenticated
with check (
 bucket_id = 'article-images'
 and public.is_academy_staff()
 and (storage.foldername(name))[1] = auth.uid()::text
);

create policy article_images_public_read on storage.objects
for select to public
using (bucket_id = 'article-images');

create policy article_images_owner_delete on storage.objects
for delete to authenticated
using (
 bucket_id = 'article-images'
 and (
  public.current_academy_role() = 'admin'
  or (storage.foldername(name))[1] = auth.uid()::text
 )
);
