# Internal linking tool

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Analyze stored audit data and propose changes; no crawler activation or CMS writes.

## Goal and data

Rankdar advertises internal links in its content tooling. Rasad starts with an observed link graph and explainable suggestions for a verified site. Google recommends crawlable anchor links with useful anchor text. A recommendation is not a claim that adding a link improves ranking.

- Use eligible pages from a single completed audit snapshot and stored HTML-derived anchor edges. If snapshot data doesn't yet contain them, define a versioned local extractor over fixture or already available audit content before wiring a worker. Resolve relative `a[href]` against the recorded page/base URL; enforce known origin boundary and skip mailto, tel, non-HTTP schemes and self-loops. Treat each edge as observed in static HTML, distinct from navigation injected later or an actual Google crawl.
- Present incoming observed links and candidates with zero observed eligible inbound links, not "orphaned" when coverage is incomplete. Separate missing target, excluded target, unknown crawl coverage and absent edge. Suggest candidates using transparent page topic/title overlap, same locale and valid eligible targets; use Arabic-aware normalization but preserve original anchor text. Show source page, target, existing source-context snippet if allowed, and reason. Do not invent anchor placements or exact text based on unseen content.
- Store/derive graph and suggestions keyed by workspace/site/audit/revision. Cap page and edge volume and evaluate on read-only fixtures. Keep raw snippets out of telemetry, maintain existing safe URL policy and no third-party calls. Dashboard filtering and exporting follow site access; users implement changes manually.

## Acceptance

- Fixtures cover URL normalization, redirects/unknown canonicals, duplicated anchors, EN/AR matching, partial snapshots and invalid schemes. Assert stable suggestion ordering, identical results on replay and no cross-tenant graph reads. Design uses accessible rows with coverage label on mobile. Feature remains off for real scans until crawler and data review gates pass.

## Sources checked 2026-12-10

- [Rankdar public content tooling](https://rankdar.com/).
- [Google link best practices](https://developers.google.com/search/docs/crawling-indexing/links-crawlable).
