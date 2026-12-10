# GA4 connection

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Implementation and external activation are separate gates.

## Goal

Let an authorized workspace admin connect one GA4 property per verified Rasad site and show first-party organic sessions and key events beside Search Console clicks. Never treat a click as a session, infer visitor identity, or claim the connection improves Google ranking. Semrush documents GA and Search Console connections. Rasad starts with site-level aggregates and an explicit data source label.

## Flow and permissions

1. A signed-in owner or admin opens the verified site's integrations page and starts Google consent. Require the selected site to belong to the active workspace and the existing role policy to allow integration management.
2. Bind callback state to the active session, user, workspace, site and provider. State is random, short-lived and single-use; use PKCE and a configured exact callback URL. Reject replay, switches of workspace/user and unregistered destinations. Use the server-only read scope `https://www.googleapis.com/auth/analytics.readonly`; never ask for edit or Universal Analytics permissions.
3. Through a provider interface, list accessible properties with Admin API `accountSummaries.list` and pagination. Property IDs come from that authorized response, not arbitrary form input. Show the name and ID; the admin confirms the match to the verified site. A GA4 property can represent several hosts, so do not imply property ownership proves the binding. Filter report traffic to the verified site's approved hostname set. If that query shape is incompatible, show unsupported, not unfiltered property totals.
4. Owners and admins can reconnect or disconnect. Disconnect locally revokes use and cancels future sync by changing state; provider revocation and data deletion are separate, reviewed operations. A viewer sees permitted aggregate reports, never tokens or the property picker.

## Storage and read model

- Proposed `workspace_integrations`: `workspace_id`, `site_id`, provider, selected property reference, role-bound author, scope, encrypted token bundle with key version and AAD, health status and timestamps. Unique site/provider within tenant; enforce composite ownership references and FORCE RLS. Keep secrets out of job args, logs, exports, analytics and UI. A pending reconnect does not replace a working connection until selection commits.
- Proposed `site_ga4_daily`: workspace/site/property/day/timezone key and nullable sessions, key events and quality flags. Use GA4 `properties.runReport` with `date`, an explicit `Organic Search` channel filter and approved host filter; confirm dimension/metric compatibility for the pinned request before enabling. Use the property report day and timezone, not server UTC. Do not store user IDs, events or raw provider payloads. Do not sum session counts across separate host buckets if that can double-count a session.
- Allowlisted finite request shapes only. A per-property queue serializes sync; idempotent upsert of daily aggregates with source window and observation timestamp. Treat `429` and retryable errors as stale/deferred; back off, cap retries and respect quota metadata. A revoked or unauthorized token needs reconnection, not infinite retries. Show last successful sync. Distinguish a measured zero from no rows and incomplete data. Carry sampling, thresholding and other-row flags into reports and exports.

## Acceptance and release gates

- Synthetic-only phase, flags default false and no provider network calls. Fixture journeys: authorize, select, reconnect, disconnect, invalid state, replay, workspace/property mismatch and late response after disconnect. Unit contract tests for hostname/channel filters, stats and quota states. Non-superuser RLS tests prove workspace A cannot read workspace B's integration or aggregates. Audit actor and action without provider details in the log.
- A later release needs a separately approved real consent app, verified redirect/consent configuration, production key custodianship, provider requests tested in an authorized property, and legal review for fields, regions and retention. Cannot be enabled by the spec. No Google project, OAuth app, live scopes or API calls are created here.
- Copy for native review: Connect Google Analytics (GA4) / ربط إحصاءات Google ‏(GA4); Last synced / آخر مزامنة; Reconnect / إعادة الربط; Partial results / نتائج جزئية.

## Sources checked 2026-12-10

- [Semrush GA and Search Console connections](https://www.semrush.com/kb/857-google-analytics-and-search-console).
- [Google Analytics Admin API property summaries](https://developers.google.com/analytics/devguides/config/admin/v1/rest/v1beta/accountSummaries/list), [Data API runReport](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport), [quotas](https://developers.google.com/analytics/devguides/reporting/data/v1/quotas), [response metadata](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/ResponseMetaData).
