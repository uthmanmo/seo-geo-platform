Project Blueprint: AI-Era SEO + GEO Platform
Master documentation for building an Arabic-first, globally extensible SEO and Generative Engine Optimization (GEO) platform, built under a zero-budget constraint. Version 1.0 · Written to be handed to an AI coding agent in phases.
0. How to use this document with an AI coding agent
This is a master blueprint, not a single prompt. Do not paste all of it in one message and say "build everything". Models lose precision on long, mixed-purpose context, and large one-shot builds produce code that looks complete but is untested and inconsistent.
Recommended workflow:
1.  Always include Sections 1, 2, 8 (architecture overview), 11 (security rules), 20 (conventions). Save them in the repo as AGENTS.md / docs/00-master.md. Re-attach them to every session.
2.  Per phase, add only that phase's section from Section 19 plus the modules it references.
3.  One vertical slice at a time: database migration → backend → API → UI → tests → docs. Each slice must pass its acceptance criteria before the next starts.
4.  After every phase, ask the agent to update docs/ and add an ADR (Section 21) for any decision that deviated from this blueprint.
5.  Never let the agent invent: external API limits, pricing, free-tier quotas, or legal claims. Mark them TO VERIFY and check manually.
1. Vision, positioning, goals
Vision. The first SEO platform designed for both classic search and AI answers (GEO), with first-class Arabic (RTL, spelling variants, dialects) and a pricing model that works for small businesses and agencies.
Positioning. Not "a cheaper Semrush". Semrush's moat is a large proprietary keyword and backlink dataset built over many years; it cannot be matched at zero budget. Our wedge:
• GEO measurement as a core product, not an add-on.
• Arabic-quality: spelling variants, dialect-aware prompts, RTL UX.
• Actionable output ("what to fix, in order") rather than raw dashboards.
• Bring-your-own-key (BYOK) for expensive data, so our marginal cost stays near zero.
Goals (12 months).
• G1: A working audit + GEO product used by real sites.
• G2: Positive gross margin per paying user from day one.
• G3: Architecture that can swap data providers without rewriting the product.
Non-goals (explicitly out of scope initially).
• Building a global keyword database or a web-scale backlink index from scratch.
• Scraping Google results pages (violates Google's terms; unreliable; legal risk).
• Mobile apps, white-label, marketplace, enterprise SSO (later phases).
2. Constraints and strategic decisions
Constraint
Consequence
Zero budget
Free tiers only at start; every paid dependency must be user-funded (BYOK) or revenue-funded.
Solo / tiny team plus AI agent
Monolith-first, minimal services, boring technology.
Data is the cost center
Abstract all data sources behind provider interfaces.
Arabic-first
i18n and RTL from the first commit, not retrofitted.
Key decisions.
• D1 Modular monolith, not microservices.
• D2 Provider abstraction layer for all external data (swap-able).
• D3 Free/own-data first: Google Search Console API (user's own sites), own crawler, public datasets, user-supplied API keys.
• D4 Never store users' third-party API keys in plaintext; encrypt at rest (Section 11).
• D5 Credits ledger from day one, so pricing can change without refactoring.
3. Users and jobs-to-be-done
Persona
Job
Success looks like
Small business owner (clinic, restaurant, shop)
"Tell me what to fix to get found, in plain words."
Receives prioritized fix list; sees ranking/AI mention improve.
Freelance SEO / consultant
"Audit a client site and produce a report fast."
Branded PDF report in minutes.
Agency
"Monitor many clients and show proof."
Multi-site dashboard, scheduled reports.
Content writer
"Know what to write and whether AI cites me."
Brief + GEO score.
4. Competitive analysis (summary)
• Semrush / Ahrefs: deepest data, expensive, global; Arabic support is not the core.
• Rankdar: Arabic + English, low price, credit-based, wide feature set, free tools as acquisition (Search Radar, AI readiness check), WordPress plugin, MCP.
• Gaps to attack: depth in GEO analytics (prompt sets, citation tracking over time, competitor share of AI voice), plain-language guidance, transparent unit economics, BYOK flexibility.
5. Product scope and roadmap
Phase
Name
Core deliverable
P0
Foundations
Repo, CI, auth, i18n/RTL, design system, credits ledger, observability
P1
Site Audit + AI Readiness
Crawler, technical audit, GEO-readiness checks, report
P2
Search Console Intelligence
OAuth GSC, rankings/clicks/queries, opportunity detection
P3
GEO Visibility (BYOK)
Prompt sets, multi-LLM mention/citation tracking, trends
P4
Content + Reports
Briefs, content score, PDF/link reports, scheduled emails
P5
Keyword/Competitor data
Provider-backed research (paid via credits/BYOK)
P6
Backlinks (open data first)
Common Crawl-derived link graph for limited use
P7
Agency features
Teams, roles, white-label, API, WordPress plugin
Ship P0-P3 before building anything else. P3 is the differentiator.
6. Functional requirements by module
6.1 Auth, accounts, workspaces
• Email+password and Google OAuth; email verification; password reset.
• Workspace (tenant) owns sites, credits, members. Roles: owner, admin, member, viewer.
• Session security: httpOnly secure cookies, rotation, device list, logout-all.
6.2 Site Audit crawler
• Input: domain/URL, page limit by plan.
• Respects robots.txt and crawl-delay; identifies itself with a documented user agent and info page; rate limits per target host.
• Extracts: status codes, redirects chains, canonical, meta robots, title/description, headings, hreflang, structured data, internal links, images/alt, response time, content length, language and direction.
• Checks: broken links, duplicate titles/descriptions, missing canonicals, orphan pages, redirect loops, mixed content, sitemap validity, robots issues.
• Output: issues with severity, affected URLs, "how to fix", estimated effort/impact.
• Must run as background jobs with progress, resume, and cancellation.
6.3 GEO readiness check (static, zero API cost)
• Can AI crawlers access the site (robots.txt rules for known AI user agents)?
• Is key content present in server-rendered HTML (no JavaScript dependence)?
• llms.txt presence/validity (treat as emerging, not guaranteed ranking factor).
• Schema.org coverage and validity (Organization, LocalBusiness, Product, Article, FAQ where appropriate).
• Entity clarity: consistent NAP, about page, authorship, citations, sameAs links.
• Answer-format content: question headings, concise answers, tables, freshness dates.
• Output: score, checklist, prioritized fixes.
6.4 Search Console intelligence
• OAuth with minimum scopes (read-only).
• Sync queries, pages, countries, devices daily; store history beyond Google's retention window.
• Features: position/click trends, cannibalization detection, low-CTR high-impression opportunities, decay detection, branded vs non-branded split, Arabic spelling-variant grouping.
6.5 GEO visibility tracking (BYOK-first)
• User defines a prompt set (questions customers ask) per site, in Arabic and/or English, with country/dialect context.
• System runs prompts on selected LLMs using the user's own API keys (or platform credits on paid plans).
• Detect: brand mention (exact, fuzzy, transliteration variants), citation of site URLs, sentiment/framing, competitors named, position in answer.
• Store raw response, parsed result, model, timestamp, parameters (for reproducibility).
• Handle non-determinism: run each prompt N times, report rate not single result.
• Trend charts, share-of-voice vs named competitors, alerts on change.
• Provider adapters: OpenAI, Anthropic, Google Gemini, Perplexity, xAI; interface identical, easily extended. Verify each provider's terms and API availability (TO VERIFY).
6.6 Content tools
• Brief generation from live top results (via provider), content score, GEO-friendliness check (answer blocks, entities, schema suggestions).
• AI generation always optional, user-reviewed, never auto-published.
6.7 Reports and automations
• PDF and shareable web report (read-only token link), Arabic/English, RTL-correct.
• Scheduled email reports; webhooks and Slack/Telegram notifications.
6.8 Billing and credits
• Credits ledger (append-only), reservations, refunds on failure, idempotent charges.
• Plans, add-ons, invoices; payment providers selectable per region (card gateway plus regional options). Do not store card data (use hosted checkout).
6.9 Admin
• Internal admin: user lookup, impersonation with audit log, credit adjustments, job inspector, feature flags.
7. Non-functional requirements
Area
Target
Availability
99.5% initially; graceful degradation when providers fail
Performance
p95 page load under 2.5 s; API p95 under 500 ms (excluding async jobs)
Scalability
Horizontal workers; queue-based; no in-memory job state
Accessibility
WCAG 2.2 AA, keyboard navigation, RTL tested
i18n
Arabic + English at launch; locale-aware numbers/dates; Hijri optional
Privacy
Data minimization; delete/export on request
Cost
Per-job cost tracked; margin alarms
Maintainability
Typed code, tests, documented modules
8. Architecture
8.1 Overview
Modular monolith with separate worker processes:
• Web app + API (one codebase): server-rendered UI, REST/JSON API (OpenAPI described).
• Workers: crawler, GSC sync, GEO runner, report renderer, email sender.
• Queue: durable job queue with retries, backoff, dead-letter, priorities, per-tenant fairness.
• Database: PostgreSQL (primary store).
• Cache: Redis-compatible store for rate limits, sessions (optional), short-lived caches.
• Object storage: raw crawl snapshots, reports, exports.
• Provider layer: interfaces for data providers (keywords, SERP, backlinks, LLMs) with adapters and a cost model.
8.2 Suggested zero-cost starting stack (TO VERIFY current free-tier limits)
Layer
Option
Language/framework
TypeScript, Next.js (or Remix/SvelteKit), Node workers
DB
Postgres on Neon or Supabase free tier
Queue
Postgres-backed queue (e.g. pg-boss) to avoid extra infra
Storage
Cloudflare R2 or Supabase Storage
Hosting
Cloudflare Pages/Workers, Vercel, or Fly.io free allowances
Email
Resend/Brevo free tier
Observability
Sentry free, Grafana Cloud free, structured logs
CI/CD
GitHub Actions
Charts/PDF
Open-source libs (Recharts/ECharts; headless Chromium or a PDF library with Arabic shaping verified)
Free tiers change and have limits (sleep, row caps, bandwidth). Design so the app can move to paid infrastructure by configuration, not code rewrite.
8.3 Key design patterns
• Provider interface per capability, e.g. KeywordProvider, LLMProvider, BacklinkProvider; each returns normalized types and declares costEstimate().
• Idempotent jobs with deterministic keys; safe retries.
• Event log for domain events (audit completed, ranking changed) feeding alerts and automations.
• Multi-tenancy: tenant ID on every row; enforce with database row-level security plus application checks; automated tests that attempt cross-tenant access.
• Snapshot storage: keep raw responses for reproducibility and cheaper re-analysis.
• Feature flags for gradual rollout.
8.4 Crawler architecture
• Fetcher pool with per-host politeness, global concurrency cap, timeouts, response size cap, content-type allow-list.
• Optional headless rendering only for sampled pages (expensive); default is HTML-only, which also measures AI-crawler visibility truthfully.
• URL frontier in DB with state machine (queued, fetching, done, failed, blocked).
• SSRF defense is mandatory (Section 11).
8.5 Scaling path
1.  Single region, one DB, one worker type.
2.  Split worker types by workload; read replica for analytics.
3.  Time-series/columnar store (ClickHouse or similar) for rank/GEO history when volume demands.
4.  Dedicated crawler fleet; regional egress.
9. Data model (core entities)
User, Workspace, Membership, Site, Crawl, Page, Issue, IssueInstance, GscConnection, GscDailyMetric, PromptSet, Prompt, LlmProviderKey (encrypted), GeoRun, GeoResult, Mention, Citation, Competitor, Report, ReportShareToken, CreditLedgerEntry, Plan, Subscription, Job, AuditLog, ApiKey, Webhook, FeatureFlag.
Rules: UUID primary keys; created/updated timestamps; soft delete only where legally required to keep; migrations are versioned, reversible, reviewed; PII columns tagged in schema docs.
10. API design
• Versioned REST (/v1), OpenAPI spec as source of truth, generated typed client.
• Pagination (cursor), filtering, consistent error format (code, message, request ID).
• Idempotency keys for charge-causing endpoints.
• Rate limits per tenant and per key; clear headers.
• Webhooks signed (HMAC) with replay protection.
• Public API only after internal API is stable (P7).
11. Security and privacy (non-negotiable)
Standards to follow: OWASP Top 10, OWASP ASVS (target Level 2), OWASP API Security Top 10, CIS basic hardening, 12-factor config.
11.1 Threat model highlights
Threat
Mitigation
SSRF via crawler or URL inputs
Resolve DNS then block private/loopback/link-local/metadata ranges (IPv4+IPv6); re-validate after every redirect; no credentials in crawler environment; egress allow-list at network level where possible
Account takeover
Strong password hashing (Argon2id), breach-password check, MFA (TOTP/passkeys), login throttling, new-device alerts
Broken access control / cross-tenant leakage
Tenant checks in a single data-access layer; Postgres RLS; automated negative tests
Stolen third-party keys (BYOK, OAuth tokens)
Envelope encryption with a managed KMS or libsodium with key rotation; never log; show once; per-key spending limits; revoke flow
Injection (SQL, XSS, template)
Parameterized queries/ORM; output encoding; strict CSP; sanitize any user/crawled HTML before display
Prompt injection from crawled pages or LLM outputs
Treat all crawled/LLM content as untrusted data; never let it trigger tool actions; strip/neutralize instructions; separate parsing from generation
Abuse / cost attacks (free-tier farming, credit exploits)
Email verification, rate limits, bot challenge on signup, credit reservation, anomaly alerts
CSRF / clickjacking
SameSite cookies, CSRF tokens, frame-ancestors CSP
Dependency compromise
Lockfiles, pinned versions, automated update PRs, audit in CI, avoid brand-new releases
Secrets leakage
Secret manager/env only, pre-commit and CI secret scanning
Data loss
Automated encrypted backups, restore drills, point-in-time recovery
DDoS
CDN/WAF in front, caching, rate limits
11.2 Privacy and compliance
• Identify applicable laws by market: GDPR (EU users), Saudi PDPL, UAE data protection law, Egypt data protection law (TO VERIFY with a qualified lawyer before launch).
• Privacy policy, terms, cookie consent, data processing terms for agencies.
• Data export and deletion within defined SLAs; retention schedule per table.
• Document sub-processors (hosting, email, payments, LLM providers).
• GSC and Google API usage must comply with Google API Services User Data Policy.
• Crawler etiquette: publish bot info page, honor robots.txt, provide opt-out contact.
• Do not scrape Google or other engines in violation of their terms; use licensed providers or user-owned data.
11.3 Security process
• Security review checklist per pull request; dependency and secret scans in CI.
• Logging without sensitive data; immutable audit log for admin and billing actions.
• Incident response plan (roles, severity levels, comms template, post-mortem).
• Before launch: third-party penetration test or at minimum a structured self-assessment against ASVS L2; bug-bounty/disclosure policy (security.txt).
12. DevOps and environments
• Environments: local, preview (per PR), staging, production; config by environment variables only.
• Infrastructure as code where available; reproducible local setup via Docker Compose.
• CI: lint, typecheck, unit/integration tests, migration check, security scan, build; CD with manual approval for production.
• Zero-downtime migrations (expand/contract); feature flags for risky changes.
• Monitoring: uptime checks, error tracking, job queue depth, provider error rates, cost per job, p95 latency; on-call alerts routed to one channel.
• Backups and disaster recovery: RPO 24 h initially, RTO 4 h; restore tested monthly.
13. Testing strategy
• Unit tests for parsers, scoring, ledger math (high coverage on money and security code).
• Integration tests against a real test database.
• Contract tests for each provider adapter using recorded fixtures.
• Crawler tests against a local fixture site with traps (redirect loops, huge pages, malicious redirects to internal IPs).
• E2E tests for signup, audit, GEO run, report, billing.
• Security tests: authz matrix, SSRF suite, XSS payloads, rate-limit tests.
• Arabic/RTL visual regression tests; PDF rendering checks with Arabic text shaping.
• Load test before public launch.
14. UX, design system, i18n
• Design tokens, light/dark, RTL-first layout using logical CSS properties.
• Plain-language copy; every issue has "why it matters" and "how to fix".
• Empty states, skeleton loading, clear credit cost shown before running anything.
• Arabic: correct spelling-variant handling, Arabic-Indic digit option, font with good Arabic coverage, proper bidi handling for mixed Latin/Arabic.
• Onboarding: connect site, run first audit in under 3 minutes.
15. Analytics and success metrics
• Product: activation (first audit completed), weekly active sites, GEO runs per user, report shares.
• Business: MRR, gross margin per plan, CAC channel mix, churn, credit utilization.
• Quality: crawl success rate, issue false-positive feedback rate, job failure rate.
• Privacy-respecting analytics only (no invasive tracking); consent where required.
16. Monetization and unit economics
• Free tier with small, hard caps; paid plans by usage; BYOK discount (we do not pay LLM cost).
• Rule: price each credit above its worst-case marginal cost plus margin; never ship a feature without a cost-per-run estimate.
• Plans suggestion (validate with users): Free, Starter, Pro, Agency; GEO add-on; one-off credit packs.
• Regional pricing and local payment methods once volume justifies.
• Revenue add-ons later: managed services, white-label, API access.
17. Go-to-market (zero budget)
• Free tools as acquisition (AI readiness check, Arabic keyword spelling checker, schema builder): each is a landing page with SEO value.
• Publish transparent research (e.g. monthly Arabic AI-answers study) to earn links and press.
• Community: Arabic SEO groups, X/LinkedIn, YouTube tutorials, partnerships with agencies.
• Founder-led sales: 20 pilot users, weekly feedback loop, case studies.
• Document everything publicly (build in public) to attract early adopters.
18. Risk register
Risk
Likelihood
Impact
Mitigation
Data costs exceed revenue
High
High
BYOK, credits, cost telemetry, provider abstraction
LLM output non-determinism undermines trust
High
Medium
Multiple runs, report rates, store raw outputs
Provider ToS/API changes
Medium
High
Adapters, fallbacks, monitoring, contracts review
Legal exposure (scraping, privacy)
Medium
High
No SERP scraping, robots compliance, legal review
Free-tier limits break production
High
Medium
Config-based migration path, usage alerts
Security incident
Medium
Very high
Section 11, pen test, incident plan
Scope creep
High
High
Phase gates, non-goals list
Solo-founder burnout / bus factor
Medium
High
Documentation, automation, small scope
Strong incumbents copy GEO
Medium
Medium
Speed, Arabic depth, community
19. Phase specifications with acceptance criteria
P0 Foundations
Deliver: monorepo, CI, linting, typed API skeleton, auth, workspaces, i18n/RTL, design system, credits ledger, job queue, observability, security headers, secret scanning. Acceptance: new user can sign up, verify email, create workspace; cross-tenant access test suite passes; CI blocks on failing security scan; deployed preview and staging.
P1 Site Audit + AI Readiness
Deliver: crawler with politeness and SSRF protection, issue catalog (at least 40 checks), GEO readiness checklist, report page. Acceptance: audits a 500-page site reliably; SSRF test suite passes; false-positive review on 10 real sites; results deterministic for the same snapshot.
P2 Search Console Intelligence
Deliver: OAuth flow, daily sync, history store, opportunity and cannibalization detection, Arabic variant grouping. Acceptance: token encrypted and revocable; sync idempotent; dashboards match GSC UI within documented tolerance.
P3 GEO Visibility
Deliver: prompt sets, provider adapters (at least 3), BYOK vault, run scheduler, mention/citation parser, trends, alerts. Acceptance: repeat runs show variance stats; keys never appear in logs; per-key spend caps enforced; parser accuracy at least 90% on a hand-labeled Arabic and English test set.
P4 Content and Reports
Deliver: briefs, content score, PDF and shareable reports, scheduled emails. Acceptance: Arabic PDFs render correctly (shaping, RTL); share links expire/revoke; emails pass SPF/DKIM/DMARC.
P5-P7
Define detailed specs only after P3 ships and real usage informs priorities (keyword/competitor data providers, open-data backlinks, agency features, WordPress plugin, public API).
20. Engineering conventions (give to the coding agent every time)
• TypeScript strict mode; no any without justification comment.
• Small modules; each external dependency wrapped behind an interface.
• Every PR: tests, migration notes, security checklist, docs update.
• Never log secrets, tokens, full LLM responses with PII, or raw API keys.
• All money/credit operations in database transactions with idempotency keys.
• All user-supplied URLs go through the shared safe-fetch utility only.
• Naming, folder layout, error handling, and commit style documented in docs/conventions.md.
• When uncertain about an external fact (limits, pricing, legal), write TO VERIFY and stop rather than guess.
Suggested repository layout: apps/web, apps/worker, packages/core, packages/providers, packages/db, packages/ui, packages/i18n, docs/ (master, ADRs, runbooks, threat-model, data-dictionary).
21. Documentation set that large engineering teams produce
Document
Purpose
Vision / one-pager
Why the product exists
PRD (Product Requirements Document)
What to build, for whom, success metrics
User stories and acceptance criteria
Testable behaviors
Technical Design Document / RFC
How it will be built; reviewed before coding
Architecture diagrams (C4: context, container, component)
Shared mental model
ADRs (Architecture Decision Records)
Why each major decision was made; one short file each
Data dictionary and ER diagram
Every table/field, owner, sensitivity
API spec (OpenAPI)
Contract between front and back
Threat model (STRIDE) and security requirements
Security designed in, not bolted on
Privacy / DPIA
Data flows and legal basis
Test plan
Strategy and coverage targets
Runbooks
How to operate, deploy, rollback, recover
SLO/SLI definitions
What reliable means
Incident response and postmortem template
Learning from failures
Design system / UX specs
Consistency
Release plan and rollout strategy
Safe delivery
Roadmap and risk register
Priorities and uncertainty
ADR template: Title, Status, Context, Decision, Alternatives considered, Consequences.
22. Prompts to give the coding agent (templates)
Session starter. "Read docs/00-master.md (vision, architecture, security, conventions). We are implementing Phase X, module Y. Do not exceed this scope. First produce a plan with files to create or change, data model changes, and test list. Wait for approval."
Implementation. "Implement step N of the approved plan. Write tests first for security-sensitive and money-related logic. Run the test suite and show results. List anything marked TO VERIFY."
Review. "Act as a security reviewer. Check this diff against Section 11 and the OWASP ASVS L2 checklist. List violations by severity with fixes."
Retrospective. "Update docs, add ADRs for any deviation, and list risks discovered."
23. Open questions to resolve before P2/P3 (owner to decide)
1.  Initial target vertical and country (affects prompt sets, languages, payments).
2.  Which LLM providers to support first, and each one's terms for automated querying and result storage.
3.  Hosting region and data residency needs for Saudi/UAE customers.
4.  Legal entity and payment processor availability in the founder's country.
5.  Free-tier ceilings and the trigger point for moving to paid infrastructure.
End of blueprint v1.0. Update this file as decisions change, and keep a changelog.
