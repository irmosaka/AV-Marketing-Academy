-- Shared market intelligence catalog for TV, audio, monitors and digital products only.
-- Existing price_products / price_entries remain untouched during migration.

create extension if not exists pgcrypto;

create table if not exists public.market_products (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique,
  name text not null,
  brand text,
  model text,
  category text not null check (category in ('tv','audio','monitor','digital')),
  product_type text,
  own_brand boolean not null default false,
  size_inches numeric(6,2),
  technology text,
  image_url text,
  digikala_url text,
  torob_url text,
  digikala_product_id text,
  features jsonb not null default '{}'::jsonb,
  active boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists market_products_category_idx on public.market_products(category, active);
create index if not exists market_products_brand_idx on public.market_products(brand);
create index if not exists market_products_model_idx on public.market_products(model);

create table if not exists public.market_product_matches (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.market_products(id) on delete cascade,
  source text not null check (source in ('digikala','torob')),
  external_id text,
  external_url text,
  external_title text,
  match_method text not null default 'manual' check (match_method in ('manual','exact_model','reviewed_suggestion')),
  confidence numeric(5,4),
  verified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id, source),
  unique(source, external_id)
);
create index if not exists market_matches_source_idx on public.market_product_matches(source, external_id);

create table if not exists public.market_price_observations (
  id bigint generated always as identity primary key,
  product_id uuid not null references public.market_products(id) on delete cascade,
  source text not null check (source in ('company','digikala','torob','legacy_catalog','manual')),
  seller_name text,
  amount_raw numeric(20,2),
  currency text not null default 'IRR' check (currency in ('IRR','IRT')),
  amount_rial numeric(20,2),
  availability text check (availability in ('available','unavailable','unknown')),
  source_url text,
  observed_at timestamptz not null default now(),
  batch_id uuid,
  raw_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint market_price_positive check (amount_raw is null or amount_raw >= 0),
  constraint market_price_rial_positive check (amount_rial is null or amount_rial >= 0)
);
create index if not exists market_observations_product_time_idx on public.market_price_observations(product_id, observed_at desc);
create index if not exists market_observations_source_time_idx on public.market_price_observations(source, observed_at desc);
create index if not exists market_observations_batch_idx on public.market_price_observations(batch_id);

create table if not exists public.market_ingestion_runs (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('digikala','torob','catalog_import','both')),
  status text not null check (status in ('running','success','partial','failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  products_attempted integer not null default 0,
  observations_inserted integer not null default 0,
  products_failed integer not null default 0,
  error_summary text,
  details jsonb not null default '{}'::jsonb
);
create index if not exists market_ingestion_runs_time_idx on public.market_ingestion_runs(source, started_at desc);

create or replace function public.touch_market_product()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists market_product_touch on public.market_products;
create trigger market_product_touch before update on public.market_products
for each row execute function public.touch_market_product();

alter table public.market_products enable row level security;
alter table public.market_product_matches enable row level security;
alter table public.market_price_observations enable row level security;
alter table public.market_ingestion_runs enable row level security;

grant select, insert, update, delete on public.market_products, public.market_product_matches to authenticated;
grant select on public.market_price_observations, public.market_ingestion_runs to authenticated;
grant usage, select on sequence public.market_price_observations_id_seq to authenticated;

drop policy if exists market_products_authenticated_read on public.market_products;
create policy market_products_authenticated_read on public.market_products for select to authenticated using (true);
drop policy if exists market_products_authenticated_write on public.market_products;
create policy market_products_authenticated_write on public.market_products for all to authenticated using (true) with check (true);

drop policy if exists market_matches_authenticated_read on public.market_product_matches;
create policy market_matches_authenticated_read on public.market_product_matches for select to authenticated using (true);
drop policy if exists market_matches_authenticated_write on public.market_product_matches;
create policy market_matches_authenticated_write on public.market_product_matches for all to authenticated using (true) with check (true);

drop policy if exists market_observations_authenticated_read on public.market_price_observations;
create policy market_observations_authenticated_read on public.market_price_observations for select to authenticated using (true);
drop policy if exists market_runs_authenticated_read on public.market_ingestion_runs;
create policy market_runs_authenticated_read on public.market_ingestion_runs for select to authenticated using (true);

-- Ingestion writes use the Supabase service role from a server-side GitHub Actions runner.
-- No service-role key is ever shipped to the browser.
create or replace view public.market_latest_prices with (security_invoker = true) as
select distinct on (o.product_id, o.source, coalesce(o.seller_name,'')) 
  o.id, o.product_id, o.source, o.seller_name, o.amount_raw, o.currency,
  o.amount_rial, o.availability, o.source_url, o.observed_at, o.batch_id
from public.market_price_observations o
order by o.product_id, o.source, coalesce(o.seller_name,''), o.observed_at desc;

grant select on public.market_latest_prices to authenticated;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='market_products') then
    alter publication supabase_realtime add table public.market_products;
  end if;
end $$;
