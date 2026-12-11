# Rasad audit CSV, schema v1

Status: offline fixture contract only. No route, hosted file, customer export, connector or outbound Google call.

One row per stored, completed audit snapshot for one verified workspace site. The selected range is inclusive, at most 31 source days and 100 rows. An empty range yields no file. If over the row limit, narrow the range; do not use a truncated export. Header labels are fixed ASCII; the file is UTF-8 with CRLF row endings. The site label, domain, raw URLs, credentials and Google property IDs are not exported.

| Field | Type | Meaning |
| --- | --- | --- |
| `schema_version` | Text | `1`. |
| `source` | Text | `audit`. Search Console and GA4 exports are unavailable in v1 of this fixture. |
| `site_key` | Text | Opaque internal site UUID. |
| `source_date` | Date | Stored snapshot completion date in UTC, `YYYY-MM-DD`. |
| `source_timezone` | Text | `UTC` for audits, not the user's display timezone. |
| `quality_state` | Text | `complete` for a present count; `partial` for an unknown count. This describes the exported snapshot count, not site coverage. |
| `snapshot_id` | Text | Opaque audit run UUID. Distinct runs can share a date. |
| `pages_found` | Integer, nullable | Recorded page count on the completed audit. Blank means unknown, `0` is a recorded zero. |

In Looker Studio, choose the CSV upload option and map dates and metrics explicitly. Uploads append rather than replace, so use non-overlapping windows or a new dataset if exporting a window again. Check duplicates by `site_key` and `snapshot_id`. Before any release, validate an authorized synthetic import against the current UI and confirm the entitlement at request and download. Do not send files to Google from Rasad.

Changelog: v1 defines audit snapshot grain and the eight field names above. Breaking changes require a new version.
