# Runbook: crawler settings

Status: describes the code from reading it (WO-P1-01D). Not run against a live crawl: crawling is off.

## What decides whether a crawl can run

1. The constant `AUDIT_CRAWL_ENABLED` in `packages/core/src/audit-job.ts` is `false`. Turning it on is a code change and a deploy (owner decision 13). Environment variables cannot turn it on.
2. With the constant on, the worker reads the settings below and **refuses to start** if any required one is missing or malformed. The message lists variable names and rules only, never values.
3. With the constant off, the settings are not required. A value that is present is still checked by `pnpm --filter @seo-geo/core check-env`.

## Variables

| Variable                 | Required when crawling is on | Default                    | Rule                                                                |
| ------------------------ | ---------------------------- | -------------------------- | ------------------------------------------------------------------- |
| `CRAWLER_NAME`           | yes                          | none                       | 3 to 40 chars, letters, digits, dash, underscore; not a placeholder |
| `CRAWLER_INFO_URL`       | yes                          | none                       | real https URL, no credentials, not example/localhost/test host     |
| `CRAWLER_VERSION`        | no                           | `1.0` (TO VERIFY)          | `1`, `1.2` or `1.2.3`                                               |
| `AUDIT_MAX_PAGES`        | yes                          | none                       | 1 to 1000 (engineering ceiling)                                     |
| `AUDIT_MAX_DEPTH`        | yes                          | none                       | 1 to 10 (engineering ceiling)                                       |
| `AUDIT_MIN_DELAY_MS`     | no                           | 1000 (owner, 2026-12-06)   | 0 to 60000                                                          |
| `AUDIT_MAX_RUN_MS`       | no                           | 900000 (owner, 2026-12-06) | 1000 to 3600000                                                     |
| `AUDIT_FETCH_TIMEOUT_MS` | yes                          | none                       | 1000 to 120000                                                      |
| `AUDIT_MAX_BYTES`        | yes                          | none                       | 1024 to 50000000                                                    |

The user agent is built as `<CRAWLER_NAME>/<version> (+<CRAWLER_INFO_URL>)`. The robots product token is `CRAWLER_NAME`.

The name has no default in code on purpose. The owner approved `RasadBot` on 2026-12-06, and the info URL needs the crawler domain, which is not decided. Set both in the deployment environment when that is done.

Site verification fetches use their own neutral user agent (`site-verification/0`), not the crawler identity.

## Not built yet

Crawl-delay handling (cap 30 s), retries for 5xx and timeouts with 1 s then 4 s backoff, no retry on 401 and 403, and halving the rate on 429 and 503 are owner decisions (docs/product/owner-decisions-2026-12-06-batch2.md) that the runner does not implement. One request at a time per site is how the runner works today (it fetches pages in sequence).
