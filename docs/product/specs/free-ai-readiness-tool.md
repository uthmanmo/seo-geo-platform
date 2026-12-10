# Free AI readiness tool (public) — spec

Status: draft for implementation (US-1.5). Source AC: `docs/product/prd.md` US-1.5 —
"Free AI readiness tool (public). AC: no sign-up for first result; rate-limited; SSRF-safe."
Positioning: `docs/product/value-add-differentiation.md` D11 (free Arabic SEO/GEO tools hub,
acquisition + education) and the free-tool loop (run → shareable result → sign-up to track).

## What it does

A public page at `/[locale]/tools/ai-readiness` (en + ar). A visitor pastes a URL, presses one
button, and gets a result on the same page with no sign-up: an AI-readiness score for that one
page, the top findings in the same vocabulary the product audit uses, and a sign-up CTA to track
the site over time. One page per run, never a crawl.

## Checks (reuse, never re-implement)

- Fetch the page with `safeFetch` from `@seo-geo/core/net` (the same SSRF-safe transport the
  verifier uses: DNS resolution pinned to the fetched connection, private/loopback/link-local
  ranges refused, redirects re-validated, byte and time caps). SSRF-safety references:
  OWASP Server-Side Request Forgery Prevention Cheat Sheet
  (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).
- Analyze the HTML with `auditHtml` from `@seo-geo/core` (the per-page analyzer the audit worker
  runs, same finding codes: title, description, canonical, h1, noindex, JSON-LD, AEO question
  structure, E-E-A-T signals, no-js content).
- Fetch `robots.txt` for the origin (same safeFetch, capped) and run `aiCrawlerAccess` /
  `blockedAiCrawlers` from `@seo-geo/core` geo-readiness: which named AI crawlers the site blocks.
  robots.txt handling follows RFC 9309 (https://www.rfc-editor.org/rfc/rfc9309.html) and the
  crawler policy in `docs/product/crawler-policy-and-identity.md`: the tool identifies itself
  honestly and honors a disallow of its own agent.
- Score: the same "pages without a high-severity problem" style summary the audit shows, adapted
  to one page (0–100 presentation only; no invented benchmarks, no engine names — product copy
  rule). Findings render through the existing `audit.finding.*` catalog entries.

## Rate limiting (abuse boundary)

Anonymous, so the key is the trusted client IP (`@seo-geo/core/net` ip helpers, proxy-aware only
behind our own edge). Limits via the existing `PgRateLimiter` (`rate_limit_hit`, fail-closed):

- `tool.aiReadiness`: 5 runs per IP per hour (starting value, TO VERIFY with the owner — the
  fetch is one outbound request, but each run costs us bandwidth and the target a hit).
- A global ceiling of 500 runs per day across all IPs, same limiter with a fixed key: when the
  ceiling is hit the page says the tool is busy and to try later (copy below), never an error dump.
- Repeated identical URLs within the hour return the stored result of the last run for that URL
  (cache row, see below) instead of a new fetch; a cached return does not spend the IP's limit.

## Storage

New table `free_tool_runs` (migration 0039): id, url_hash (sha256 of the normalized URL, indexed),
url (text, for the cached render), result jsonb (score + finding codes + pages-affected counts +
blocked crawlers), created_at. No user id, no IP stored (the rate limiter stores its own keys and
is the only place the IP touches the database). Retention: rows older than 30 days deleted by the
retention sweep (ADR-011 follow-up); nothing here is personal data — the URL is the visitor's input.

## Flag and money boundaries

- `FREE_TOOLS_ENABLED`, default false in every environment, like the other live flags. Nothing
  changes in production while it is false (page 404s).
- No credits, no plan quota, no provider calls: on-page checks only. `AI_ENGINE_KILL_SWITCH` and
  the AI-visibility flags are untouched.
- Signup stays as configured per environment; the CTA links to the existing signup/login flow,
  which already handles the paused state.

## Page structure and copy

1. H1 + one-line promise + the URL field + button. EN H1 "Check your AI readiness",
   AR H1 «تحقّق من جاهزية موقعك للذكاء الاصطناعي» (native review pending, like all ar copy).
2. Result: score, "what blocks AI crawlers" (robots), top findings grouped by area (Search, AI
   readiness, Answers/structured data, Trust) with pages-affected always 1 (one page), and the
   existing "Why it matters and how to fix" links.
3. CTA: "Track this site over time — create a free account" / AR equivalent; when signup is paused
   the existing paused state handles it.
4. A short methodology note linking the (separately queued) methodology page; no stats, no claims.

All strings through the i18n catalog (en/ar, de/es/fr explicit null), arabic-review.csv rows
pending owner review. RTL + wide/narrow screenshots per the UI bar.

## Error and abuse states (copy)

- Invalid or private/disallowed URL: one line, no detail leak ("We can't check that address. Make
  sure it's a public page.").
- Target unreachable/timeout: "We couldn't reach that page. Try again in a moment."
- Rate limited: "You've run several checks already. Try again in about an hour — or create an
  account to audit your whole site."
- Global busy: "The tool is busy right now. Try again later today."

## Tests

- SSRF: the safeFetch hardening suite already covers range blocking and redirect re-validation;
  add tool-level tests that a private-range URL and a redirect-to-private URL are refused with the
  generic copy.
- Rate limit: per-IP limit enforced, cached repeat is free, global ceiling engages, limiter failure
  refuses (fail-closed).
- Analysis: a fixture page yields the same codes `auditHtml` produces (no re-implementation drift).
- Page tests: anonymous render, result render, error states, CTA present; en + ar.
- Robots: a site disallowing our agent is reported as blocking that crawler, not fetched anyway.

## Out of scope

Multi-page crawl, signed-in extra quota, shareable public result URLs (the D11 loop's "share" step
is a later slice), the other free tools in the hub (schema, robots tester, llms.txt, SERP preview).
