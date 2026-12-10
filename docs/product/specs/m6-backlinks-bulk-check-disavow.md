# M6 addendum: Bulk link checker and disavow review

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. V1 is offline import and review. No link crawling, paid dataset, autonomous disavow or upload.

## Goal and evidence boundary

Rankdar advertises link checking and a disavow file. Rasad M6 adds bulk review for a verified site's backlog using already authorized, user-imported or fixture backlink evidence. It does not build a web-scale index or label unscored links safe/toxic. A disavow file is a high-impact action: Google's guidance recommends it only when both the volume of spammy/artificial/low-quality links is substantial and they have caused or are likely to cause a manual action. Attempt removal when appropriate; a tool score alone is not evidence.

## M6 workflow and contract

- Owner imports bounded UTF-8 CSV of source URL, target URL, and optional observation time and source label. Validate target in the verified property, reject credentials and non-HTTP schemes, normalize host and remove fragments without collapsing distinct path/query semantics. Never fetch URLs in v1. Use source-tagged observation state (`imported`, `known`, `unverified`, or `conflicting`) and deterministic dedupe. Show bad and truncated rows explicitly. Separate known existing audit facts from user import. Future link status fetch/provider access requires separate authorization and policy review.
- Candidate review records selection manually, rationale, evidence/source, property, reviewer and immutable export revision. Later completion does not imply a link was removed. Show a clear warning, check eligibility and ask the user to confirm the intended URL-prefix property; do not infer ownership from matching domains or suggest unsupported Domain properties. Require explicit line review and a deliberate confirmation before local draft download. Never select by a numeric score or auto-generate a draft from all imports.
- Optional current-list import allows the owner to merge explicitly reviewed additions and preserve prior rules. Show adds/retains/omits and require confirmation of omissions; default retain. Never delete local or external lists. Export Google-compatible text, one exact page URL or `domain:host` per line with optional comments, bounded by Google's published format and explicit current limits; block empty or ambiguous export. Do not offer destination submission, automation, browser actions or claim upload happened. Remind that a new upload replaces the existing list for that property.

## Acceptance and release gates

- Test malformed input, long/non-UTF-8 lines, line and formula injection, Unicode host rules, credentials, unsupported property, scoped targets, duplicate evidence, existing list retention, explicit omits, sorted format and cross-tenant access. Verify no external fetch or submission in all fixtures and no unfair synthetic labelling. Accessible review in Arabic and English; show ASCII prefix and URL direction.
- All provider jobs and public launch remain off. Before public UX, review copy against current Google guidance, retention/storage permissions and user confirmation path. Any real third-party backlink provider first needs separate rights/cost approval. No crawler or automatic disavow in M6.

## Sources checked 2026-12-10

- [Rankdar public Link Checker and backlinks description](https://rankdar.com/).
- [Google Search Console disavow guidance and format](https://support.google.com/webmasters/answer/2648487?hl=en), [Search Engine Land explanation](https://searchengineland.com/guide/how-to-disavow-backlinks).
- [Rasad M6 roadmap](../prd.md#m6-backlinks--local-listings-p6--m7-agency-white-label-public-api-adstraffic-p7).
