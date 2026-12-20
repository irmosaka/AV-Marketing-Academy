# AV Market Intelligence ingestion

Scope is intentionally limited to `tv`, `audio`, `monitor`, and `digital`. No home-appliance categories are imported.

## Runtime secrets
Configure these repository Actions secrets before enabling scheduled runs:

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `DIGIKALA_MCP_URL` (the approved MCP HTTP endpoint; keep this configurable)
- Optional: `TOROB_API_BASE` (defaults to Torob's public search API base)

The service-role key is used only in the GitHub Actions runner. Never put it in React, HTML, Vite variables, or committed files.

## One-time setup
1. Run `supabase-market-intelligence-migration.sql` in the Supabase SQL editor.
2. Add the Actions secrets above.
3. Run the workflow manually once. It imports the Apple-to-Apple catalog, then collects prices for products with known source URLs/IDs.

## Data rules
- Canonical storage is Rial. Source values in Toman are multiplied by 10 exactly once at ingestion.
- Every observation is append-only; do not overwrite historical prices.
- A zero or missing price is not treated as a valid price observation.
- A Torob search result is not automatically linked to a catalog item unless model/title matching is sufficiently strong. Uncertain matches are logged for review.
- Failed source requests never erase the last successful observation.
- The collector uses conservative pacing and records run status, failures and freshness.

## Source limitations
Digikala uses the read-only MCP protocol already used by the Apple-to-Apple prototype. This is an unofficial dependency and can be rate-limited or blocked upstream. The endpoint must be provided as a secret and monitored.
Torob's unofficial public search/detail endpoints are not a guaranteed commercial API. The official Torob Sync repository documents a merchant-to-Torob product feed, not a competitor-price lookup API. Validate current endpoint access and terms before treating this connector as production-grade.
