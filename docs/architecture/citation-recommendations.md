# Recommendations linked to AI citations (design, step d)

Status: design plus a pure module (`packages/core/src/citation-gaps.ts`). No AI provider is called. No citation data exists in the repo yet (the `sv_ai_citations` table is in the post-P0 spec only), so nothing is shown to users from this yet.

## Question the product must answer
For a prompt a user tracks: which sources did AI engines cite instead of the site, and which page of the site should be fixed.

## What exists
- Audit engine: findings per page (`buildAuditReport`, `areaFor`, `metaFor`). Areas geo, aeo, trust are the ones that plausibly affect being cited.
- Spec B3 (docs/specs/search-visibility-spec.md): citation analysis, URL normalization, "cited in the answer" vs "listed beside it", engines with no sources are marked "no sources", never guessed.

## What this adds
`buildCitationRecommendations({ siteHost, observations, findings, relevantAreas })`:
- Input `CitationObservation`: prompt, engine, whether the engine returns sources, the source URLs with kind cited/listed/unknown, and an optional `targetUrl` (the page the user mapped to that prompt).
- URLs are normalized (host lower-case, no www, tracking params and fragment dropped, trailing slash trimmed). The site's own subdomains count as the site.
- Per prompt state: `site_cited`, `gap` (sources returned, none from the site), `no_sources`.
- Beating sources are listed only for `gap` prompts, ranked by how many engines cited them.
- Pages to fix: only pages explicitly mapped to a gap prompt, with that page's audit findings in the relevant areas. Mappings outside the audited host and its subdomains are ignored, even if matching finding data was passed. A gap prompt with no mapped page is listed in `unmappedGapPrompts`. The module never guesses which page answers a prompt.
- `dataState`: `no_citation_data` (no observations), `partial` (some prompt without sources), `complete`.

## Honesty rules for presentation (when a screen uses this)
- `no_citation_data`: show an empty state that says AI visibility checks have not run. No example numbers.
- Any example/mock content must carry a visible "example" label, as the MCP page does.
- "Beating" means cited where the site was not, on the checked prompts and engines only. It is not a ranking and not a traffic claim.
- Engines without sources are shown as "no sources", not as a gap.
- Which areas count as relevant (`relevantAreas`) is a product choice; the default proposal is geo, aeo, trust, and it stays provisional like the audit severity labels.

## Not built (needs data or an owner decision)
- Storage for observations (`sv_ai_citations`, post-P0, needs migration and RLS review).
- Live provider calls (needs accounts and spend: owner decision).
- Source type classification (official, wiki, forum, news).
- UI. The next step after data exists is a results section; nothing is wired into pages in this PR.
