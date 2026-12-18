# Sitemap generator and submission

Status: APPROVED FOR BUILD (owner, Dec 10, 2026). Internal spec. Generate locally first. No upload, external submission, live crawl or broader Google credentials until separately approved.

## Goal and v1 workflow

Rankdar advertises generating sitemap XML, checking it and giving submission steps. Rasad starts at a verified workspace site: select a completed local audit to seed candidates, review exclusions, preview, download and follow a manual Search Console guide. Existing Rasad marketing `apps/web/app/sitemap.ts` and core parser serve different purposes; neither is the customer generator.

- Input source is a verified site and either approved stored audit evidence or an explicitly imported bounded URL list. Include only absolute same-site canonical URLs the user intends to index. For audit-backed input, exclude non-200, redirects, noindex, disallowed pages, URLs canonicalized elsewhere, credentials and fragments. Never infer an imported URL is indexable. Mark manual inputs unverified and require review. No network lookup needed for the generator. No new crawler behavior.
- Serialize valid UTF-8 XML with standard namespace, escaping and stable ordering. Deduplicate canonical URLs. Output at most the lower of product caps and protocol limits (50,000 URLs or 50 MB uncompressed per sitemap). V1 reports over-limit and asks for a smaller set rather than pretending it exported all pages; sitemap indexes are a later extension. Include `lastmod` only from a trusted content-modification source, not crawl date or current time. Preview lists total, excluded-by-reason and sources.
- Keep download tenant-bound with safe headers. If allowing import of existing XML, use bounded parse with DTD/entity loading disabled; current location-only parser is suitable for candidate reading, not proof of conformance. Report failed or partial parsing without dropping entries silently.

Local generator verification: [RFC 3986](https://www.rfc-editor.org/rfc/rfc3986.html) defines a percent escape as `%` followed by two hex digits. The fixture excludes malformed escapes rather than rewriting URLs. The [Sitemaps protocol](https://www.sitemaps.org/protocol.html) requires each `<loc>` to be shorter than 2,048 characters. Tests exercise this boundary and the fixture's lower 1,000-row and 2,000,000-byte caps, with the byte check on the escaped XML. An over-limit result contains no partial XML. This does not mount the form or add an audit evidence reader.

## Submission boundary and acceptance

- Initial flow guides the user to host the sitemap on their site and submit it in verified Search Console. A submitted sitemap is a hint, not a guarantee of crawling, indexing or ranking.
- A later flagged submission adapter could submit only the confirmed hosted URL to the selected verified property and record actor/property/URL/status without secrets. Read-only GSC consent is insufficient: a separately scoped write grant and an explicit submission confirmation are required. Unit/contract checks use a mock. No external call, automatic retry, ping endpoint or change to `robots.txt` in v1.
- Test exact URL/XML escaping, Arabic URLs, out-of-site/path cases, duplicate inputs, unverified status, ambiguous canonical, lastmod omission, boundary limits, tenant isolation, and disabled submit. Verify manual instructions and accessible short EN/AR explanations before release.

## Sources checked 2026-12-10

- [Rankdar sitemap public description](https://rankdar.com/).
- [Google: build and submit a sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [Search Console API Sitemaps](https://developers.google.com/webmaster-tools/v1/sitemaps).
