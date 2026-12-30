-- AV Price Intelligence: safe baseline-file management
-- Run this migration in Supabase SQL Editor after the existing price intelligence
-- migrations and the admin-access migration.
begin;

alter table public.price_import_batches
  add column if not exists file_sha256 text;

create unique index if not exists price_import_batches_file_sha256_uidx
  on public.price_import_batches(file_sha256)
  where file_sha256 is not null;

alter table public.price_entries
  add column if not exists source_batch_id uuid
  references public.price_import_batches(id) on delete set null;

create index if not exists price_entries_source_batch_idx
  on public.price_entries(source_batch_id)
  where source_batch_id is not null;

-- Conservatively associate legacy current prices with a batch only when the
-- amount matches and the live row was updated shortly after that batch upload.
-- Ambiguous/older records remain unlinked and are never guessed.
with candidates as (
  select distinct on (pe.id)
    pe.id as price_entry_id,
    pei.batch_id
  from public.price_entries pe
  join public.price_import_entries pei
    on pei.product_id = pe.product_id
   and pei.list_type = pe.list_type
   and pei.amount is not distinct from pe.amount
  join public.price_import_batches b on b.id = pei.batch_id
  where pe.source_batch_id is null
    and pe.updated_at >= b.uploaded_at
    and pe.updated_at <= b.uploaded_at + interval '30 minutes'
  order by pe.id, b.uploaded_at desc, b.source_date desc
)
update public.price_entries pe
set source_batch_id = c.batch_id
from candidates c
where pe.id = c.price_entry_id;

create or replace function public.delete_price_import_batch(p_batch_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_batch public.price_import_batches%rowtype;
  v_entry record;
  v_previous record;
  v_reverted integer := 0;
  v_removed integer := 0;
  v_snapshots integer := 0;
begin
  if auth.uid() is null or not public.is_price_intelligence_admin() then
    raise exception 'فقط مدیر سامانه مجاز به حذف فایل مبنا است.'
      using errcode = '42501';
  end if;

  select * into v_batch
  from public.price_import_batches
  where id = p_batch_id
  for update;

  if not found then
    raise exception 'فایل مبنا پیدا نشد.' using errcode = 'P0002';
  end if;

  select count(*) into v_snapshots
  from public.price_import_entries
  where batch_id = p_batch_id;

  -- Only live prices explicitly tagged as originating from this batch are
  -- changed. Manual edits (source_batch_id IS NULL) remain untouched.
  for v_entry in
    select pe.id, pe.product_id, pe.list_type
    from public.price_entries pe
    where pe.source_batch_id = p_batch_id
    for update
  loop
    select
      pei.amount,
      pei.batch_id
    into v_previous
    from public.price_import_entries pei
    join public.price_import_batches b on b.id = pei.batch_id
    where pei.product_id = v_entry.product_id
      and pei.list_type = v_entry.list_type
      and pei.batch_id <> p_batch_id
    order by b.source_date desc, b.uploaded_at desc
    limit 1;

    if found then
      update public.price_entries
      set amount = v_previous.amount,
          source_batch_id = v_previous.batch_id,
          updated_by = auth.uid()
      where id = v_entry.id;
      v_reverted := v_reverted + 1;
    else
      delete from public.price_entries where id = v_entry.id;
      v_removed := v_removed + 1;
    end if;
  end loop;

  -- Snapshot rows cascade from this batch. The live prices have already
  -- been restored to the latest remaining snapshot where applicable.
  delete from public.price_import_batches where id = p_batch_id;

  return jsonb_build_object(
    'deleted_batch_id', p_batch_id,
    'deleted_snapshots', v_snapshots,
    'reverted_prices', v_reverted,
    'removed_current_prices', v_removed
  );
end;
$$;

revoke all on function public.delete_price_import_batch(uuid) from public;
revoke all on function public.delete_price_import_batch(uuid) from anon;
grant execute on function public.delete_price_import_batch(uuid) to authenticated;

commit;
