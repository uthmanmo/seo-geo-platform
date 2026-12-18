# Looker Studio audit CSV v1

Status: offline contract only. The synthetic generator and its download checks are not mounted. This is a file format, not a Google connection, a data grant or a report already uploaded to Looker Studio.

## File and row definition

- Filename `rasad-audit-v1.csv`. UTF-8, header on the first row, CRLF line endings and a final CRLF. Columns follow the order below.
- One row is one audit snapshot for the selected site, not one URL or one observation per day. `snapshot_id` is unique within the file. Different snapshots may share a date. Rows sort by `source_date`, then `snapshot_id`.
- The offline contract accepts an inclusive date range of up to 31 days and no more than 100 snapshots. A date with no snapshots gets no row. Empty or unavailable data does not produce a CSV. A missing metric in an existing row is blank, not a measured zero.

| Column | Type | Meaning |
| --- | --- | --- |
| `schema_version` | Text | Literal `1`. |
| `source` | Text | Literal `audit`; no blended or provider source. |
| `site_key` | UUID as text | Opaque identifier for the one selected site, not a URL, title or Google property ID. |
| `source_date` | Date | UTC date label `YYYY-MM-DD` assigned to this snapshot. |
| `source_timezone` | Text | Literal `UTC`. |
| `quality_state` | Text | `complete` if `pages_found` is present or `partial` if it is blank. This field describes metric presence, not the completeness of a crawl or site. |
| `snapshot_id` | UUID as text | Stable identifier for one snapshot, used to spot duplicate imports. |
| `pages_found` | Integer or blank | Recorded count, including zero when measured. Blank means unknown. Do not infer that all found pages were fetched, indexed or charged. |

No raw URL, credential, search term or personal detail is a column. Use no spreadsheet formula as a field value. An invalid row fails the whole export instead of silently disappearing.

## Manual import after release

Google's [Upload CSV files to Looker Studio](https://cloud.google.com/looker/docs/studio/upload-csv-files-to-looker-studio) guide says uploads append rather than merge. To avoid double-counting, use non-overlapping snapshots or a new data set. Map `source_date` to a date, `pages_found` to a numeric metric and the UUIDs to text dimensions. Check a synthetic row with zero and one with blank after mapping: keep them distinct. Do not use these instructions as permission to upload a file or connect an account.

## Version history

- Version 1: initial audit snapshot format, as defined by the [offline serializer](../../../packages/core/src/looker-audit-csv.fixture.ts) and its [golden tests](../../../packages/core/src/looker-audit-csv.fixture.test.ts).
- A breaking change uses a new version and new data dictionary entry. Do not mix versioned formats in one data set.

Still unverified: import in an authorized synthetic Looker Studio environment, production export access, native copy and any retention policy for export logs.
