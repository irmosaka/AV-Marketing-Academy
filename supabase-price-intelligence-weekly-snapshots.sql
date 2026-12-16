-- Weekly immutable snapshots for AV Price Intelligence.
-- Run once in Supabase SQL Editor. Existing live prices and audit history are preserved.
begin;

create table if not exists public.price_import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  source_date date not null default current_date,
  uploaded_by uuid references auth.users(id) on delete set null,
  uploaded_at timestamptz not null default now(),
  product_count integer not null default 0,
  price_count integer not null default 0
);

create index if not exists price_import_batches_date_idx
  on public.price_import_batches(source_date desc, uploaded_at desc);

create table if not exists public.price_import_entries (
  batch_id uuid not null references public.price_import_batches(id) on delete cascade,
  product_id uuid not null references public.price_products(id) on delete cascade,
  list_type text not null check (list_type in ('company','market')),
  amount numeric(18,2) check (amount is null or amount >= 0),
  primary key (batch_id, product_id, list_type)
);

create index if not exists price_import_entries_product_idx
  on public.price_import_entries(product_id, list_type);

alter table public.price_import_batches enable row level security;
alter table public.price_import_entries enable row level security;

grant select, insert, update, delete on public.price_import_batches to authenticated;
grant select, insert, update, delete on public.price_import_entries to authenticated;

drop policy if exists price_import_batches_authenticated_all on public.price_import_batches;
create policy price_import_batches_authenticated_all on public.price_import_batches
  for all to authenticated using (true) with check (true);

drop policy if exists price_import_entries_authenticated_all on public.price_import_entries;
create policy price_import_entries_authenticated_all on public.price_import_entries
  for all to authenticated using (true) with check (true);

commit;
