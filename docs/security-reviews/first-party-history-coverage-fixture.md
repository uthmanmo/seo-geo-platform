# First-party history coverage fixture boundary

The offline coverage fixture composes only trusted server-side facts (fixture or test
reads) into per-source coverage for one workspace/site/window. It never accepts
request-body data, and it adds no table, route, provider transport, import job,
persistence or entitlement decision. Audit, GSC and GA4 facts are covered separately;
the function takes at most one Google fact per call so sources cannot be merged into
one bucket.

States follow the approved spec: no connection, provider unavailable, importing, not
yet observed, stale, partial and ready. A measured zero is a valid observation; a null
or partial-quality row is a listed gap, never a zero. Missing days are returned as an
explicit bounded list and are never filled or carried forward. Staleness is explicit fixture input, not inferred from trailing gaps. The earliest
valid observation is scoped to the requested window, not the lifetime of the source.

A property or revision switch starts a new lineage: facts whose stored identity does
is missing or does not match the current connection are refused, so old rows are never spliced onto a new
lineage without disclosure. Facts from another tenant or site, malformed days,
duplicate or out-of-window rows, invalid revisions and invalid source timezones all
fail closed with no coverage.

Tenant isolation is still enforced by the existing member-transaction reads and RLS;
this fixture is defense in depth on top. The integration test composes the real audit
and GA4 reads for two workspaces, proves each tenant covers only its own lineage
(including a same-domain pending site observing nothing), keeps a stored zero as an
observation, and confirms foreign facts fail closed.

Live ingestion, checkpoints, coverage persistence, retention periods, provider
permissions and any mounted history or export surface remain gated by the owner
decisions recorded in `first-party-history-fixtures.md` and
`../product/owner-decisions-2026-12-11-first-party-history.md`.
