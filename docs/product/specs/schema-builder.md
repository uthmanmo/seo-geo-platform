# Schema builder

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Generate and check JSON-LD locally; never install it on the site.

## Goal and v1 workflow

Rankdar publicly advertises building schema and applying it through WordPress. Rasad starts with a read-only workspace tool: choose a verified site and page, pick a preset, enter visible facts, validate, preview and copy JSON-LD. Use Article, Organization and BreadcrumbList as the initial presets. Do not imply every preset can produce a rich result. Schema.org vocabulary checks and Google eligibility checks are different and neither guarantees display.

- Provide typed form definitions and a versioned ruleset. Article needs only confirmed author, headline and dates where provided. Organization values must be user's own verified facts. Breadcrumb inputs preserve ordered items and exact labels. Do not infer ratings, opening hours, endorsements, credentials, dates or claims from examples. Require confirmation that markup matches visible page content.
- Generate deterministic `@context`/`@type` and escaped JSON from typed data. Render as text and serialize separately for copy or download; never execute user input, fetch remote contexts or allow arbitrary HTML. Only allow relevant URL schemes and reject credentials in URLs. Preserve Arabic and mixed-script content; provide EN/AR labels and a left-to-right code block with keyboard-safe copy.
- Distinguish valid JSON, vocabulary/preset warnings, and Google feature notes with version and links. Report duplicates only if existing audit evidence has the same page and type. Unknown is not invalid. Store drafts only when explicitly saved, scoped by workspace/site/page/revision under RLS. No publish, connector, plugin, schema discovery crawler or external validator calls in v1.

## Acceptance

- Golden fixtures for every preset include escaping, Unicode and URL handling, duplicates, missing facts and no unsupported claims. Verify copied JSON parses consistently and pasted text does not execute in the app. Test cross-tenant draft reads plus Arabic/mobile form, preview and keyboard usability.
- Release gate: review rules against scoped current documentation, confirm native copy and ensure the output examples are unmistakably fictitious. Feature flag defaults off.

## Sources checked 2026-12-10

- [Rankdar public feature descriptions](https://rankdar.com/), [Rankdar WordPress plugin](https://wordpress.org/plugins/rankdar-seo/).
- [Google structured data introduction](https://developers.google.com/search/docs/appearance/structured-data/intro-structured-data), [Schema Markup Validator](https://validator.schema.org/).
