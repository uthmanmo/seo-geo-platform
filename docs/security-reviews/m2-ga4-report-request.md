# M2 GA4 report request contract

Scope: unmounted and synthetic only. Input must come from an authorized selected property and the current verified site. This contract is not an authorization check or a network client. No credentials, flags, queue, provider calls, schema, or writer changes.

- Allow only a GA4 property resource, a single canonical exact HTTPS hostname, and 1 to 31 real inclusive dates. No unscoped fallback or relative dates.
- Fix the report to date, sessions and key events. Apply exact hostname and Organic Search session channel together. Do not group by host or sum split host buckets. Do not create data for empty dates. Request property quota metadata; this slice neither stores nor acts on it.
- Classify invalid shape as unsupported, authentication or permission failure after credential handling as reconnect, and quota/server failures as deferred. Never log or expose raw provider messages. Retry timing and scheduling are future work, not automatic behavior.
- Synthetic tests cover host/origin substitution, wildcard, address, port, path, invalid resource, bad dates, leap boundary, maximum window, no pagination override and documented failures. Compatibility of the exact combined dimensions, filters and metrics still must be validated with an authorized property at release. If incompatible, remain unsupported rather than dropping filters.

Official references: [runReport](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/properties/runReport), [API schema](https://developers.google.com/analytics/devguides/reporting/data/v1/api-schema), [filter expression](https://developers.google.com/analytics/devguides/reporting/data/v1/rest/v1beta/FilterExpression), [errors](https://developers.google.com/analytics/devguides/reporting/data/v1/errors).
