-- Price intelligence v2: Toman-native prices, historical observations and marketplace ratings.
-- Safe additive migration. Existing observations are preserved; no conversion to Rial is performed.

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

create or replace view public.market_latest_prices
with (security_invoker = true) as
select distinct on (o.product_id, o.source, coalesce(o.seller_name,''))
  o.id, o.product_id, o.source, o.seller_name,
  coalesce(o.amount_toman, case when o.currency='IRT' then o.amount_raw end) as amount_toman,
  o.currency, o.availability, o.source_url, o.observed_at, o.batch_id,
  o.product_rating, o.rating_count, o.review_count, o.rating_scale,
  o.source_product_id, o.source_product_title
from public.market_price_observations o
order by o.product_id, o.source, coalesce(o.seller_name,''), o.observed_at desc;

grant select on public.market_latest_prices to authenticated;
grant select on public.market_price_observations to authenticated;
