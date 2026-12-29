# AV Market Intelligence ingestion

Scope is intentionally limited to `tv`, `audio`, `monitor`, and `digital`. No home-appliance categories are imported.

## Runtime secrets
Configure these repository Actions secrets before enabling scheduled runs:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- Optional: `TOROB_API_BASE` (defaults to Torob's public search API base)\n- Optional: `MARKET_HTTP_PROXY` (approved HTTP(S) proxy URL if either marketplace blocks GitHub-hosted runner traffic)

The service-role key is used only in the GitHub Actions runner. Never put it in React, HTML, Vite variables, or committed files.

## One-time setup
1. Run `supabase-market-intelligence-migration.sql` and `supabase-market-intelligence-v2.sql` in the Supabase SQL editor.
2. Add the Actions secrets above.
3. Run the workflow manually once with `catalog` to import the Apple-to-Apple catalog and dated historical snapshots; choose `both` only when you want to attempt live Digikala/Torob collection too.

## Digikala endpoint smoke test

The React build workflow runs `digikala_probe.py` against a known AV catalog product (Snowa 55SA710 / dkp-21478361). It checks whether the public detail endpoint returns recognizable product data and reports title, price, specification, variant, seller and rating field availability. This check is deliberately non-blocking because Digikala may rate-limit or geo-block GitHub-hosted runners; a passing HTTP smoke test is not proof that every product is accessible.

**Latest observed smoke-test result (2026-12-27):** the v2 detail endpoint returned HTTP 403 from the GitHub-hosted runner; both legacy routes returned HTTP 307 self-redirects without usable product payloads. Therefore the direct Digikala connector is currently blocked/unverified in this execution environment. Do not treat Digikala prices or specifications as live until an approved access route is available and a real ingestion run succeeds.

## Data rules
- Dashboard display and canonical market-comparison unit are Toman. Keep each source's original amount and currency explicit; never relabel Rial as Toman or multiply a Toman amount by 10. Legacy Rial-only records are not shown in the Toman dashboard unless a verified conversion is available.
- Every observation is append-only; do not overwrite historical prices.
- A zero or missing price is not treated as a valid price observation.
- A Torob search result is not automatically linked to a catalog item unless model/title matching is sufficiently strong. Uncertain matches are logged for review.
- Failed source requests never erase the last successful observation.
- The collector uses conservative pacing and records run status, failures and freshness.

## Source limitations
Digikala collection tries the public product-detail endpoint `/v2/product/{id}/` first, then `/v1/product/{id}/` and `/product/v1/products/{id}/` as legacy fallbacks. It records the default-variant price and enriches the shared product catalog with available title, brand, category, rating, seller, warranty, discount, color/size and grouped technical specifications. It also stores a small variant preview and the endpoint used in product metadata. This is an unofficial public web endpoint, not a contracted commercial API; it may change, rate-limit or block automated traffic. The previous third-party MCP endpoint is intentionally not used by the scheduled collector because it is an independent dependency and its published project license is non-commercial.
Torob collection calls the public search endpoint (`/v4/base-product/search/`) and reads the result-card price in Toman. This is also an unofficial endpoint, not a guaranteed commercial API. The official Torob Sync repository documents a merchant-to-Torob product feed, not a competitor-price lookup API. Validate current endpoint access and terms before treating either connector as production-grade.


## Collector validation
- IRT observations are written to `amount_toman` with the source value unchanged. IRR observations remain explicitly labeled IRR and are not converted or exposed as Toman.
- The legacy `amount_rial` column is populated only for source values explicitly labeled IRR; it is never populated with a multiplied IRT value.
- Failures while importing the legacy TV price panel now fail the collector instead of being silently ignored. Historical snapshot fetch errors are counted and included in the ingestion-run details.
- Every run prints a compact summary with catalog, historical, live-observation, and failure counts. A green workflow is not treated as proof that every source imported successfully.
