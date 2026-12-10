# SEO share of voice for a tracked keyword set

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Real scoring remains blocked on a lawful, approved rank source and methodology validation.

## Goal

Compare visibility among a selected set of domains for a fixed keyword cohort, market, device and date. Semrush describes volume-weighted estimated traffic for tracked keywords. Rasad must distinguish a model over tracked results from measured visits, entire-market share, single-domain GSC average position and AI visibility share.

## Measurement contract

- Cohort revision pins keyword IDs and weights, locale, country or city, device, search engine, result depth, domain match type, domain set, source/version and rank-weight curve version. Normalize keywords for exact deduplication while preserving their display text. The runner supplies one successful organic ranking observation per cohort keyword and bucket; use the best eligible position for each domain. Normalize to registrable domain only in the matching mode that explicitly requests it; exact host/prefix modes must preserve their boundaries. Exclude paid listings and special blocks from v1.
- Compute each domain score as `sum(keyword_weight × rank_weight(best_organic_rank))` across the same eligible keyword subset. A successful observation where the domain is absent within depth earns zero. A missing or failed observation is unknown for every domain and excluded from the common cohort, not zero for one domain. Share is `domain_score / sum(scores for tracked domains)`, undefined if denominator is zero. Publish numerator and denominator/counterparts, included keywords, observation coverage, date, depth and weight mode. Decimal handling uses a fixed rounding step only at presentation.
- If all keywords have reliable same-segment volumes, the selected mode may weight by those volumes. Otherwise make equal-weight mode a separate explicit series, not a silent fallback. Exclude unobserved rank requests consistently; show insufficient coverage if below configured threshold. Don't compare dates across cohort revisions or incompatible coverage. Rank-weight values, provider rights, completeness threshold, data costs and curve validation are release decisions, not presumed facts.

## Implementation and acceptance

- First deliver pure computation with fixture snapshots, versioned contract and an exportable calculation trace. Store source and input revision IDs with the tenant-scoped output. Recompute a new revision instead of overwriting an old day's result. No paid provider, scraping, liveness calls or public display while disabled.
- Test known ratios, sum before rounding, failed vs observed non-ranking, all-zero denominator, multiple rankings for a domain, mismatched cohort settings, duplicate keywords/hosts and partial coverage. Add RLS isolation and EN/AR label checks. Test changing the comparison set produces a separate series and disclosure.
- Release gate: provider approval and economics, comparison/methodology review with Arabic and English samples, scoped synthetic run and explicit release signoff. Never represent these figures as visits or total market share.

Copy for native review: Share among tracked domains / الحصة بين النطاقات المتتبَّعة; Estimated visibility / ظهور تقديري; Keyword coverage / تغطية الكلمات المفتاحية.

## Sources checked 2026-12-10

- [Semrush Position Tracking overview](https://www.semrush.com/kb/549-position-tracking-overview-manual), [Semrush SEO share of voice methodology summary](https://www.semrush.com/blog/measure-seo-share-of-voice/).
- [Google Search Analytics query](https://developers.google.com/webmaster-tools/v1/searchanalytics/query), for its first-party dimensions and limits, not a cross-domain rank source.
