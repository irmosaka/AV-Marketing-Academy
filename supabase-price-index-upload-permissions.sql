-- AV Price Intelligence: granular Price Index upload permission
-- Run once in Supabase SQL Editor after the existing Price Intelligence migrations.

begin;

alter table public.profiles
  add column if not exists can_upload_price_index boolean not null default false;

alter table public.price_entries
  add column if not exists source_batch_id uuid
  references public.price_import_batches(id) on delete set null;

create or replace function public.is_price_index_uploader()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    public.is_price_intelligence_admin()
    or exists (
      select 1
      from public.profiles p
      where p.id = (select auth.uid())
        and p.can_upload_price_index = true
    );
$$;

revoke all on function public.is_price_index_uploader() from public;
revoke all on function public.is_price_index_uploader() from anon;
grant execute on function public.is_price_index_uploader() to authenticated;

-- Keep the existing administrator policies. Add only the minimum writes needed
-- by an authorized uploader to import a workbook.
drop policy if exists price_brands_upload_insert on public.price_brands;
create policy price_brands_upload_insert on public.price_brands
  for insert to authenticated
  with check (public.is_price_index_uploader());

drop policy if exists price_products_upload_insert on public.price_products;
create policy price_products_upload_insert on public.price_products
  for insert to authenticated
  with check (public.is_price_index_uploader());

drop policy if exists price_entries_upload_insert on public.price_entries;
create policy price_entries_upload_insert on public.price_entries
  for insert to authenticated
  with check (
    public.is_price_index_uploader()
    and source_batch_id is not null
    and exists (
      select 1 from public.price_import_batches b
      where b.id = source_batch_id and b.uploaded_by = (select auth.uid())
    )
  );

drop policy if exists price_entries_upload_update on public.price_entries;
create policy price_entries_upload_update on public.price_entries
  for update to authenticated
  using (public.is_price_index_uploader())
  with check (
    public.is_price_index_uploader()
    and source_batch_id is not null
    and exists (
      select 1 from public.price_import_batches b
      where b.id = source_batch_id and b.uploaded_by = (select auth.uid())
    )
  );

drop policy if exists price_import_batches_upload_insert on public.price_import_batches;
create policy price_import_batches_upload_insert on public.price_import_batches
  for insert to authenticated
  with check (
    public.is_price_index_uploader()
    and uploaded_by = (select auth.uid())
  );

drop policy if exists price_import_entries_upload_insert on public.price_import_entries;
create policy price_import_entries_upload_insert on public.price_import_entries
  for insert to authenticated
  with check (
    public.is_price_index_uploader()
    and exists (
      select 1 from public.price_import_batches b
      where b.id = batch_id and b.uploaded_by = (select auth.uid())
    )
  );

-- An uploader may remove only an incomplete batch created by themselves, and
-- only before any live price row has been attached to it.
create or replace function public.remove_incomplete_price_import_batch(p_batch_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_price_index_uploader() then
    raise exception 'مجوز بارگذاری لیست قیمت برای این حساب فعال نیست.'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.price_import_batches
    where id = p_batch_id and uploaded_by = auth.uid()
  ) then
    raise exception 'فایل مبنا متعلق به این کاربر نیست.'
      using errcode = '42501';
  end if;

  if exists (
    select 1 from public.price_entries where source_batch_id = p_batch_id
  ) then
    raise exception 'فایل دارای قیمت فعال است و از این مسیر قابل حذف نیست.'
      using errcode = '42501';
  end if;

  delete from public.price_import_batches where id = p_batch_id;
end;
$$;

revoke all on function public.remove_incomplete_price_import_batch(uuid) from public;
revoke all on function public.remove_incomplete_price_import_batch(uuid) from anon;
grant execute on function public.remove_incomplete_price_import_batch(uuid) to authenticated;

commit;
