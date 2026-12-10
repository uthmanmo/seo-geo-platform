# Owner decision: M5 keyword data source (2026-12-10, 08:09)

Decided by the owner, delegated and relayed by Main (08:09). This unblocks the M5 keyword spec.

## DECIDED

- **DataForSEO Keywords Data: Google Ads** — Standard queue by default; Live queue only for
  interactive single lookups.
- **DataForSEO Labs: Google Bulk Keyword Difficulty** for difficulty scores.
- **Google Trends** stays the free fallback.
- Rejected: Semrush, Keyword Everywhere, Serpstat.
- Scraping Google or any provider UI is prohibited.

## Constraints on the build

- The adapter sits behind the provider abstraction; it is disabled without DataForSEO credentials.
- Development and CI use the DataForSEO Sandbox and fixtures only; no real API calls.
- Responses are cached at least 30 days, keyed by (keyword, location, language).
- Batch up to 1000 keywords per task.
- Raw provider payloads are never exposed to users or the client.
- Arabic and Saudi Arabia are first-class: verify the SA location code and Arabic language code
  against the DataForSEO docs before the spec is final.
- Spend starts at $0 (no credentials configured anywhere).
