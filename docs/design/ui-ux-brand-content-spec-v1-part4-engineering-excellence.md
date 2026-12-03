# UI/UX, Brand and Content Spec (v1) — Part 4: Engineering Excellence, UX Benchmarks, QA Rubric
Draft 2026-12-03. Applies to every task instinct executes. Numbers marked **(target)** are our own proposed targets, to be tuned after real measurement; numbers marked **TO VERIFY** are external facts to confirm at the source.

## 15. Engineering excellence

### 15.1 Design-system governance (Stripe / Linear / Vercel-level discipline)
- **Single source of truth:** design tokens in `packages/ui/tokens` (JSON → CSS variables + TS types). Components consume tokens only; raw hex, px z-index, or ad-hoc durations fail lint (stylelint/ESLint custom rule).
- **Layers:** tokens → primitives (headless, accessible; library choice e.g. Radix/React Aria TO VERIFY in ADR) → components (Part 1 §8) → patterns (forms, tables, empty states) → templates (Part 2 §9.3).
- **Component contract:** each component ships with: props API (typed), all states, RTL + LTR, light + dark, keyboard map, a11y notes, motion spec, do/don't, story in the component gallery, visual regression snapshot (4 variants: ar-light, ar-dark, en-light, en-dark), and unit tests for logic.
- **Change process:** RFC-lite (a short markdown in `docs/design-rfcs/`) for new components or token changes; semantic versioning of `packages/ui` internally; deprecation = mark + codemod/migration note + removal after one phase.
- **Ownership:** one owner per component (in CODEOWNERS when team grows).
- **Gallery:** internal `/dev/gallery` route (dev/staging only) or Storybook (TO DECIDE in ADR; Storybook bundle weight vs simplicity).

### 15.2 Accessibility engineering
WCAG 2.2 AA (Part 1 §6) enforced by: axe in unit/component tests and Playwright E2E (zero serious/critical violations to merge), lint (`jsx-a11y`), contrast check of token pairs in CI (script computes ratios for every text/background token pair in both themes; fails below 4.5:1 body, 3:1 large text/UI — WCAG thresholds TO VERIFY at w3.org), keyboard E2E for each P0 flow, manual screen-reader pass per phase (NVDA, VoiceOver; AR + EN).

### 15.3 Performance budgets

| Metric | Budget | Basis |
|---|---|---|
| LCP (p75, mobile) | ≤ 2.5 s | Google "good" threshold — TO VERIFY at web.dev |
| INP (p75) | ≤ 200 ms | Google "good" threshold — TO VERIFY |
| CLS (p75) | ≤ 0.1 | Google "good" threshold — TO VERIFY |
| TTFB marketing pages (p75) | ≤ 800 ms | web.dev guidance — TO VERIFY |
| Initial JS (gzip) marketing page | ≤ 100 KB (target) | own target |
| Initial JS (gzip) app shell route | ≤ 200 KB (target) | own target |
| Font payload first view | ≤ 2 subsetted files, ≤ 120 KB total (target) | own target |
| API p95 latency (read endpoints) | ≤ 300 ms (target) | own target |
| Interaction feedback | < 100 ms visual response; < 400 ms result or skeleton (Doherty, Part 1 §2) | design principle |

Enforcement: bundle-size check in CI (fail on budget breach without an approved exception note), Lighthouse CI on marketing + auth pages (scores are lab data; field data via RUM once live), RUM with web-vitals library (TO VERIFY version) to our analytics.
Techniques: server components/streaming where framework supports (framework per ADR), route-level code splitting, image optimization (AVIF/WebP, width descriptors), font subsetting (Arabic + Latin subsets), `prefers-reduced-data` respect, no layout-shifting embeds, virtualized tables, HTTP caching + CDN.

### 15.4 Observability
- **Logs:** structured JSON, one line per event, fields: `ts, level, service, env, region, request_id, trace_id, workspace_id (opaque), user_id (opaque), route, latency_ms, status`. PII and secrets never logged (redaction middleware + test that asserts tokens/keys/passwords are masked).
- **Traces:** OpenTelemetry (TO VERIFY SDK version) across web → API → jobs → external providers; propagate `traceparent` into job payloads.
- **Metrics (RED + USE):** request rate/errors/duration per route; queue depth, job latency, retries, dead-letter count; external provider error rates and spend per BYOK key; crawler pages/min.
- **Errors:** error tracker (vendor TO DECIDE; free tier TO VERIFY) with release tagging and source maps uploaded privately.
- **SLOs (targets, after launch):** availability 99.5% monthly for app/API (target); job success rate; alert on burn rate, not on single errors. Runbooks link from each alert (build-handbook.md §Runbook).
- **User-facing:** every error shows a reference ID = `request_id` so support can find the trace.

### 15.5 Testing pyramid

| Layer | Tooling (TO VERIFY versions in ADR) | Scope | Gate |
|---|---|---|---|
| Static | TypeScript strict, ESLint, Prettier, stylelint | everything | must pass |
| Unit | Vitest (already in repo per T0.1/T0.2) | pure logic, formatters, validators, i18n utilities | must pass; coverage reported (target ≥ 80% lines on `packages/core`) |
| Component | Testing Library + axe | each UI component, both directions | must pass, zero serious a11y |
| Integration | real Postgres (embedded locally, `postgres:18.7` container in CI) | API + DB + RLS-as-app_user | must pass in CI |
| Contract | schema tests on API (OpenAPI/zod) + MCP tool schemas | request/response shapes | must pass |
| E2E | Playwright (CI only for heavy runs, env addendum §6) | P0 user journeys AR+EN | must pass in CI |
| Visual regression | Playwright screenshots (4 variants) | gallery + key screens | reviewed diffs |
| Security | dependency audit, secret scan (existing), SAST-lite lint rules, SSRF tests for fetchers | all | must pass |
| Performance | bundle budgets, Lighthouse CI | marketing + auth | must pass budgets |

Rules: tests before code (as instinct already does); every bug fix adds a failing test first; no flaky test merged (quarantine with issue link); test data uses obviously fake values.

### 15.6 Security (summary; full checklist in build-handbook.md §6)
OWASP ASVS Level 2 as reference (TO VERIFY current version), secure-by-default headers (CSP with nonces, HSTS, frame-ancestors, Referrer-Policy, Permissions-Policy), CSRF protection for cookie sessions, session cookies `HttpOnly; Secure; SameSite=Lax`, password hashing with Argon2id (parameters TO VERIFY per OWASP cheat sheet), rate limits on auth, SSRF-safe fetcher (deny private/link-local/metadata IPs, re-check after DNS resolution and redirects), BYOK keys encrypted with envelope encryption (KMS TO DECIDE), tenant isolation per ADR-004 (not redefined here), audit log for admin and security events, dependency pinning + review, least-privilege CI tokens.

### 15.7 API design
- Style: resource-oriented JSON over HTTPS, versioned path `/api/v1`, OpenAPI 3.1 generated from zod schemas (TO VERIFY library). Cursor pagination (`?cursor=&limit=`), consistent error envelope `{ error: { code, message_key, message, request_id, details? } }` where `message_key` maps to the message catalog.
- Idempotency: `Idempotency-Key` header required on POST that creates paid work or charges credits (interaction with ledger defined by ADR-005, not here).
- Rate limits: per key/user/workspace, headers `RateLimit-*` (IETF draft TO VERIFY naming) + `Retry-After`.
- Long work = async jobs: `202 Accepted` + `job_id`, `GET /jobs/{id}`, webhooks later (signed, retries).
- Time in UTC ISO-8601 in API; locale formatting only in UI. IDs opaque (UUIDv7 or similar — TO DECIDE in ADR).
- Same domain logic serves web app, public API, MCP server (one service layer, three transports) — see mcp-and-ai-integrations.md.

### 15.8 Scalability path (do the simplest thing that can scale; no premature microservices)
Stage A (P0–P2): modular monolith (web + API) + worker process + Postgres + queue on Postgres (e.g. pg-boss/Graphile Worker TO VERIFY in ADR) + object storage for reports/crawl snapshots. Stage B (P3–P5): separate worker pools by queue (crawl, geo-runs, reports), read replica, caching layer, CDN for public pages and assets, partitioning of large time-series tables (rankings, GEO runs) by month. Stage C (global): multi-region read paths, regional crawl workers, data-residency options (system-architecture.md §8). Each stage change requires an ADR with measured evidence (latency, cost, load), not guesses.

### 15.9 i18n at global scale
ICU messages, CLDR data for plurals/dates/numbers/currencies (Intl APIs), locale negotiation (user setting > URL > cookie > Accept-Language), RTL via logical CSS + `dir` on `<html>`, bidi isolation, pseudo-localization build (`en-XA` long strings and `ar-XB` RTL pseudo-locale) in CI visual tests to catch truncation and hard-coded strings, translation workflow (keys extracted, translator descriptions, native review), locale-aware collation per ADR (ICU `ar`), Arabic search normalization for matching only, time zones per user and per workspace (reports), fonts per script added with new languages.

## 16. UX benchmarks — patterns to adopt (observed public behavior; re-check before copying details, TO VERIFY)

| Product | Pattern | How we adopt it | Avoid |
|---|---|---|---|
| Semrush | Breadth of toolkits; "project" container per site; position tracking with SERP features; site audit thematic reports | Per-site area with consistent tabs; issue grouping by theme; SERP-feature icons in rankings | Overwhelming menus, upsell walls on every click, dense tables without explanation |
| Ahrefs | Clean data tables, strong filters, "Site Explorer" single-domain entry point, educational content (blog/academy) driving acquisition | One search box for any domain/keyword/prompt; filters as chips with saved presets; Academy tied to tools | Data shown without "what to do next" |
| Linear | Speed, keyboard-first, command palette, optimistic UI, calm visual design, subtle motion | ⌘K everywhere, keyboard shortcuts with `?` cheatsheet, optimistic updates with undo, skeletons <100ms | Hiding features only power users find |
| Stripe | Docs quality, clear API errors, test vs live mode, dashboards that explain numbers, billing transparency | Error envelope with codes + doc links; "sandbox" demo workspace with sample data clearly labelled; tooltips that define every metric | — |
| Vercel | Deploy-preview mindset, status clarity, real-time logs, minimal onboarding (import → done) | URL → first insight in <3 min; live job logs in admin; status page linked everywhere | — |
| Notion | Flexible blocks, templates gallery, gentle onboarding, multilingual | Report builder blocks; report & prompt-set templates gallery; empty states with templates | Unlimited flexibility that makes reports inconsistent |
| GitHub | Audit log, fine-grained tokens, clear permission scopes | API/MCP keys with fine-grained scopes, expiry, last-used | — |

Concrete adoptions list (build checklist): command palette (P0) · keyboard cheatsheet (P0) · optimistic UI + undo (P0 archive/remove) · metric definitions tooltip component (P1) · saved filter presets (P1) · demo workspace with labelled sample data (P1; sample data must be clearly fake/illustrative and never shown as real) · templates gallery (P4) · live job progress (P1) · scoped API keys (P3).

## 17. QA rubric — self-score every task (score /10, minimum 9.0 to request review)
instinct must paste this table in each task report with evidence links (CI run, screenshots, test names). Any **blocker** item failing = score capped at 6 regardless of total.

| # | Dimension | Weight | 1.0 = full marks when… | Evidence | Blocker? |
|---|---|---|---|---|---|
| 1 | Spec fidelity | 1.0 | Every acceptance criterion of the task met; deviations listed and justified | AC checklist | yes |
| 2 | Tests | 1.0 | Tests written first; unit/integration/E2E as applicable; all green in CI; new bug → regression test | CI link, test names | yes |
| 3 | Type safety & code quality | 1.0 | strict TS, no `any` without comment, lint clean, small functions, clear names, no dead code | CI lint/typecheck | no |
| 4 | Security | 1.0 | Security checklist items for touched areas pass; secret scan clean; no secrets in logs/output | checklist + scan output | yes |
| 5 | Accessibility | 1.0 | axe zero serious/critical; keyboard path works; labels/errors programmatic; contrast check passes | axe report, keyboard test | yes (UI tasks) |
| 6 | i18n & RTL | 1.0 | No hard-coded strings; AR+EN keys complete; RTL screenshots correct; plurals ICU; bidi isolation | catalog check, 4 screenshots | yes (UI tasks) |
| 7 | Design fidelity | 1.0 | Tokens only; matches Part 1–3 (spacing, type, color, motion, states); all 5 states implemented | screenshots of 5 states | no |
| 8 | Performance | 1.0 | Budgets in §15.3 met for touched routes; no N+1 queries; indexes for new queries | bundle report, query plan | no |
| 9 | Observability & errors | 1.0 | Structured logs, request IDs surfaced, errors user-friendly with reference ID | log sample (redacted) | no |
| 10 | Docs & state | 1.0 | STATE.md updated, README/ADR updated, deletions/overwrites reported, TO VERIFY items listed | diff links | yes |

Scoring: each dimension 0, 0.5 or 1.0 (no fractions in between — forces honesty). Total = sum. Non-UI tasks score dimensions 5–7 as N/A and total is rescaled to /10 (sum ÷ applicable × 10). A score < 9.0 → fix before asking Othman to review. The parent reviewer (Grok Bot / Othman) may re-score; disagreements are noted in STATE.md.
