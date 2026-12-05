# Z3.3 audit results page: security review

Scope: read-only page `sites/[siteId]/audit` and the db reads `latestRun` and `runFindings` (`packages/db/src/sv-audit-read.ts`).

| Risk                                                    | Control                                                                                                                                         | Test                                                                                        |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Another workspace reads a run or its findings           | Reads run in `withMember` (viewer or above) with the workspace set; every query also filters by workspace id; RLS applies                       | `sv-audit-read.integration.test.ts` (other workspace gets null and no rows)                 |
| Page text from crawled sites reaches the page as markup | Findings hold a code and a URL only (no page copy); React escapes both; URLs are shown as text in a `dir=ltr` element, never as links           | `audit/page.test.tsx` (renders sample URLs as text)                                         |
| A huge run is loaded into memory                        | `runFindings` is capped (5000 rows in the page, hard limit 50000 in the db function) and the page says when it is partial; totals stay complete | `sv-audit-read.integration.test.ts` (cap and total, invalid limit refused)                  |
| An unknown failure code or finding code shows odd text  | Failure codes map through a fixed list to message keys; unknown codes get the generic text; unknown finding codes get the fallback key          | `sites-view.test.ts` (including that every key resolves to real text in English and Arabic) |
| Users start crawls from the page                        | There is no start button and no write path in this page                                                                                         | `audit/page.test.tsx` (no button in the empty state)                                        |

Known gaps: the severity labels are provisional (shown with a note). Nothing creates queued runs yet, so in practice the page shows the empty state until the crawl switch and a start endpoint exist (owner items).
