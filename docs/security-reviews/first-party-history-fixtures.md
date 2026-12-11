# First-party history fixture boundary

The offline history groundwork reads completed audits for a verified site from an active workspace member transaction. The query names the tenant and site, enforces a current member role and relies on existing RLS. It returns snapshot ID, UTC completion date and observed page count only. Missing snapshots do not become zeros; a window with more than 100 snapshots must be narrowed. No new table, provider, route or entitlements are added.

Google comparison helpers operate on calendar day labels rather than timestamps and do not blend sources. Comparing GSC windows requires complete rows on both sides, the same lineage and source timezone, and known clicks and impressions. The current store does not persist GSC impressions: the fixture comparison is not displayed as real CTR. A zero denominator yields no CTR, and a zero baseline yields no percent change.

Verified domains are currently globally exclusive. Isolation tests include another tenant with the same pending domain and one with a different verified domain; the latter can read its own snapshot but not the other workspace's snapshot. Do not weaken verification for history.

Before mounting a history or export surface, enforce the [owner-approved entitlement](../product/owner-decisions-2026-12-11-first-party-history.md): latest only for trial, history for paid Basic and above, advanced comparisons and export for Pro and Agency. The stored default Basic plan alone does not prove a paid subscription. Live ingestion, checkpoints, coverage persistence, source retention and provider permissions are not part of this slice.
