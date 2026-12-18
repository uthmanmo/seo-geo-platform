# Looker Studio export

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Direct connector and automated Google writes are excluded from v1.

## Goal

Let an authorized workspace member download a clean, versioned CSV for manual import into Looker Studio, with field definitions that keep snapshots and trends reproducible. Semrush documents direct connectors for Guru or Business SEO Toolkit subscribers; this v1 is a file export, not equivalent live connectivity or a subscription entitlement claim.

## Contract and access

- Reuse the app's existing site and export permissions. Request a specific site, source, bounded date range and schema version. Validate scope on both request and download; do not support public links, service credentials or cross-workspace portfolio exports. Do not send data to Google. For a source not connected or disabled, show unavailable rather than blank or synthetic fields. Existing audit summaries are the first available export source.
- Produce one UTF-8 CSV per source/aggregation. Stable unique lowercase ASCII field names; Arabic labels belong in help, not schema identifiers. Include `schema_version`, `source`, `site_key`, `source_date`, `source_timezone`, `quality_state` and source-specific typed metrics. Export `snapshot_id` for audit facts. Unknown metrics are blank, not `0`. Use stable sort and canonical ISO dates. No raw tokens, personal data, user-entered URLs, property identifiers or individual search terms in v1.
- Export bounded ranges, authorize and stream without persistent staging where practical. Apply standard CSV escaping and spreadsheet formula-injection protection for every string field. Use a fixed header and safe filename. Never embed the site's user-provided title in a header. Include a data dictionary and versioned changelog alongside documentation. Breaking changes require a new schema version, not a silent column change.
- Guide: in Looker Studio, choose Upload CSV files and map dates, dimensions and metrics. Upload appends rather than replaces. Use a new dataset for overlapping snapshots or upload only non-overlapping windows. Provide a stable grain description so users can check for duplicates. Google-branded connector deployment, BigQuery, Sheets publishing and scheduled outbound exports are a later decision.

The [audit CSV v1 data dictionary](looker-audit-csv-v1.md) describes the offline serializer, field order, row grain, null handling and version policy. No import or connector is verified.

## Acceptance and release gates

- Golden synthetic CSV compares field names, row order, quoting, null vs zero, date, timezone and quality flags. Test Arabic UTF-8 values where supported, formula injection, out-of-range dates, invalid source, stale auth, cross-tenant export and empty export. Export itself should never contact a provider.
- Before public release, validate one synthetic CSV import with an authorized test context, agree retention for any export logs, and approve native copy. No Google account or report creation in this task.
- Copy for native review: Download CSV for Looker Studio / تنزيل ملف CSV لـ Looker Studio; Data source / مصدر البيانات; Date range / النطاق الزمني.

## Sources checked 2026-12-10

- [Semrush connector and eligible toolkits](https://www.semrush.com/kb/1197-data-studio-semrush-integration).
- [Google Looker Studio CSV import](https://cloud.google.com/looker/docs/studio/upload-csv-files-to-looker-studio).
- [Google Looker Studio Search Console connector](https://cloud.google.com/looker/docs/studio/connect-to-search-console), for the separate site and URL grains (not blended in this spec).
