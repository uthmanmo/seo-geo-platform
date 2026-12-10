# First-party SEO history

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Retention and any provider activation still need release approval.

## Goal and boundary

Show trends for owned sites using stored sources, with an honest explanation of dates and coverage. Semrush advertises different lookbacks for its proprietary products; Rasad will not claim the same dataset, reconstruct missing history, estimate competitor traffic, or buy historical data. Search Console bulk export is a separate BigQuery setup and does not belong in this initial feature.

## Build

- Add date range and equal-length prior period to the site's performance view. Render separate series for audit observations, GSC clicks/impressions and GA4 organic sessions/key events. Date label includes source timezone. Retain original source day; never merge GA4 and GSC buckets as if aligned. For CTR divide aggregate clicks by aggregate impressions, with null for zero denominator. Compare full available windows only and show absolute change if baseline zero makes a percent change undefined.
- Add `history_coverage` keyed by workspace/site/source/property/report shape and range. Track requested and observed ranges, latest sync, source timezone, continuity and quality reason. Read source facts from existing audit snapshots and eventual data sync tables; don't copy raw rows into another store. Use RLS and site ownership even if the same domain is tracked in several workspaces. A property change makes a new lineage; do not splice the old and new series without disclosure.
- An import job walks bounded date chunks oldest-first, checkpoints each completed chunk, and uses an idempotent provider/day key. Bound lookback to the lesser of source support, approved retention, tenant permission and configuration. Persist no cutoff until approved. Existing crawler and provider flags stay off. Local history with no connection only reads previously stored audits.
- States: no connection, not yet observed, importing, partial/incomplete, stale, provider unavailable, ready. Zero requires a valid observation. Do not carry the last result forward across missing dates. Keep source-separated notes visible on screen and in exports; show earliest date Rasad can verify by source rather than advertising a blanket lookback.

## Acceptance and release gates

- Synthetic RLS fixtures cover two tenants tracking the same domain; each can read only its own lineage. Idempotence tested by retrying a chunk and interrupting after partial progress. Date fixtures cross leap day, source timezone boundaries, a property switch and mismatched partial comparison windows. Missing rows render as gaps and distinct states, not zeros.
- When source sync is still disabled, the page makes no provider calls and displays existing audit snapshots plus a clear unavailable state. No automatic purge, data deletion, BigQuery project setup or storage changes. Final retention periods and provider permissions are release blockers.
- Copy for native review: History / السجل التاريخي; Available data starts / تبدأ البيانات المتاحة من; Incomplete period / فترة غير مكتملة.

## Sources checked 2026-12-10

- [Semrush historical data by toolkit](https://www.semrush.com/kb/64-historical-data).
- [Google Search Console bulk data export](https://support.google.com/webmasters/answer/12918484?hl=en).
- [Google Analytics reporting quotas](https://developers.google.com/analytics/devguides/reporting/data/v1/quotas).
