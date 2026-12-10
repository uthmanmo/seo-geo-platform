# Keyword cannibalization signals

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Candidate detection, not a diagnosis or automatic SEO change.

## Goal

Show where multiple pages of a verified site appear for a query and the dominant page changes across comparable windows. Semrush documents a Position Tracking cannibalization report that groups affected keywords and pages. Rasad's initial signal uses the site's own Search Console data, not a rank tracker, SERP screenshot, or competitor data.

## Data and rules

- Read only available Search Console facts with query, page, day and comparable country/device/search type. Use Web first; never combine search types or infer a query from a page total. Distinguish actual canonical URLs reported by the source from normalized display labels. Do not join or replace URLs using guessed canonicals.
- For consecutive comparable nonoverlapping windows, rank pages by impressions for each query. Start with two fixed two-week windows as a proposal, configurable before release. Require both windows to contain sufficient observed volume and a sufficiently distinct leader under configured thresholds. Candidate = at least two pages meet minimum evidence and the unique leader changes. Ties, suppressed/absent rows, gaps, and insufficient evidence produce an unknown or excluded outcome. If multiple pages appear without leader change, show "multiple pages observed" separately.
- Show why flagged: query, URLs, pairs of windows, observed clicks and impressions by page, and the strength limitations. Rank by configured evidence band and then impressions, not invented lost visits. Data limited to rows the source returned; privacy suppression and collection limits prevent completeness. Distinguish intentional multi-page coverage (e.g. local pages) from a confirmed issue by leaving triage to the user.

## Implementation and acceptance

1. Pure detector consumes typed aggregates and a pinned algorithm/config version; fixture inputs should include intent-neutral Arabic queries, normal locale variants, ties, meaningful leader changes, threshold boundaries and missing days. Exact grouping keys, thresholds and outcomes appear in the decision trace.
2. Store results keyed by workspace/site/source lineage/cohort/query/window/algorithm rev. Re-running a snapshot is idempotent; no historical rewrite. Validate RLS with separate workspaces tracking the same domain. Access follows the existing site report policy; never include search terms in telemetry.
3. EN/AR usable on mobile. Show sources and dates before suggestions. Suggestions may say to inspect canonical tags, intent and internal links; never issue redirects, consolidate pages, submit anything or assume the engine chose the wrong URL. Optional dismissal is workspace scoped and reversible.
4. Behind a disabled flag and mock source until GSC sync, evidence thresholds and data retention are approved. Rollback hides cards without deleting records. No sync started by this spec.

Copy for native review: Pages competing for a query / صفحات قد تتنافس على عبارة بحث; Multiple pages observed / ظهرت أكثر من صفحة; Insufficient data / بيانات غير كافية.

## Sources checked 2026-12-10

- [Semrush Position Tracking cannibalization](https://www.semrush.com/kb/1066-position-tracking-cannibalization-report).
- [Google Search Analytics query](https://developers.google.com/webmaster-tools/v1/searchanalytics/query), [Search Console dimensions and limits](https://support.google.com/webmasters/answer/17011259?hl=en).
