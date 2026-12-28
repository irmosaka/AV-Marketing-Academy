-- Price intelligence v2: Toman-native prices, historical observations and marketplace ratings.
-- Safe additive migration. Existing observations are preserved; no conversion to Rial is performed.

alter table public.market_price_observations
  alter column currency set default 'IRT';

alter table public.market_price_observations
  add column if not exists amount_toman numeric(20,2),
  add column if not exists product_rating numeric(6,3),
  add column if not exists rating_count integer,
  add column if not exists review_count integer,
  add column if not exists rating_scale numeric(6,2),
  add column if not exists source_product_id text,
  add column if not exists source_product_title text;

-- Backfill only records already explicitly labeled as Toman (IRT).
update public.market_price_observations
set amount_toman = amount_raw
where amount_toman is null and currency = 'IRT' and amount_raw is not null;

alter table public.market_price_observations
  drop constraint if exists market_price_observations_source_check;
alter table public.market_price_observations
  drop constraint if exists market_price_observations_source_check1;
alter table public.market_price_observations
  add constraint market_price_observations_source_check
  check (source in ('company','digikala','torob','technolife','legacy_catalog','manual'));

alter table public.market_product_matches
  drop constraint if exists market_product_matches_source_check;
alter table public.market_product_matches
  add constraint market_product_matches_source_check
  check (source in ('digikala','torob','technolife'));

alter table public.market_ingestion_runs
  drop constraint if exists market_ingestion_runs_source_check;
alter table public.market_ingestion_runs
  add constraint market_ingestion_runs_source_check
  check (source in ('digikala','torob','technolife','catalog_import','both'));

alter table public.market_price_observations
  drop constraint if exists market_rating_nonnegative;
alter table public.market_price_observations
  add constraint market_rating_nonnegative
  check ((product_rating is null or product_rating >= 0)
     and (rating_count is null or rating_count >= 0)
     and (review_count is null or review_count >= 0));

create index if not exists market_observations_product_source_time_idx
  on public.market_price_observations(product_id, source, observed_at desc);

-- The existing market_latest_prices view is intentionally left unchanged for backward compatibility.
-- The new dashboard reads market_price_observations directly for full historical series.


-- Allow signed-in portal users to add manual/company price observations from the dashboard.
-- Service-role ingestion remains server-side; no anonymous writes are enabled.
grant insert on public.market_price_observations to authenticated;
grant usage, select on sequence public.market_price_observations_id_seq to authenticated;
drop policy if exists market_observations_authenticated_insert on public.market_price_observations;
create policy market_observations_authenticated_insert
  on public.market_price_observations
  for insert to authenticated
  with check (true);


-- The scheduled collector uses the Supabase service_role key from GitHub Actions.
-- service_role bypasses RLS but still needs SQL table/sequence privileges.
grant all privileges on table
  public.market_products,
  public.market_product_matches,
  public.market_price_observations,
  public.market_ingestion_runs
to service_role;
grant usage, select, update on all sequences in schema public to service_role;
