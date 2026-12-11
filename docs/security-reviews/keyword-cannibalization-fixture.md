# Keyword cannibalization fixture

The detector accepts one exact query and site lineage, with matching country, device and Web search type in two adjacent 14-day fixture windows. It ranks exact reported page URLs by observed impressions without inferring canonicals. Two pages must meet the configured evidence floor in both windows, and both leaders must be distinct from their runners-up by the configured share-gap floor. When the leader does not change, the result is a separate multiple-pages-observed signal. Thresholds in tests are examples, not release settings.

The fixture returns insufficient evidence for ties, gaps, low volume, suppression, non-comparable scope or out-of-host source URLs. The evidence explains which pages and dates were observed; it does not diagnose an SEO problem or estimate lost visits. Query text stays inside the fixture result, with no telemetry, provider call, result store, public route or automated action.

Before activation, approve an actual source and query-bearing retention, validate cohort and coverage semantics for that source, decide production thresholds, add scoped persistence and UI review. Current Search Console saved reports lack query/page observations, so they cannot populate this detector.
