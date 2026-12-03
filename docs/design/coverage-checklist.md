# Coverage Checklist — every page, state, feature, integration, email and standard
Draft 2026-12-03. ✅ = covered (file § reference) · 🟡 = covered as inventory/outline, detail written when its phase starts · ⛔ = intentionally excluded (reason). File abbreviations:
P1=ui-ux-brand-content-spec-v1-part1.md · P2=…-part2.md · P3=…-part3.md · P4=…-part4-engineering-excellence.md · FPM=feature-parity-matrix.md · MCP=mcp-and-ai-integrations.md · GLB=global-market-and-i18n.md · PRD=prd.md · ARCH=system-architecture.md · TECH=tech-stack-decision.md · SEC=security-architecture.md · PAY=payments-architecture.md · BH=build-handbook.md · BP=build-plan-tasks.md · STD=engineering-standards-global.md · RISK=risk-register.md · RM=roadmap-and-dod.md · VAL=value-add-differentiation.md · NEXT=instinct-next-prompt.md

## A. Foundations

| Item | Status | Where |
|---|---|---|
| Brand, tone, psychology, ethics bans | ✅ | P1 §1–2 |
| Colors (mixed modern palette, dark/light, gradients, dataviz) | ✅ | P1 §3.1 (contrast gate BP T0.10.1) |
| Typography, spacing, radius, depth, icons, illustration | ✅ | P1 §3.2–3.4 |
| Motion system + signature animations | ✅ | P1 §4, BP T0.10.6 |
| RTL/i18n rules | ✅ | P1 §5, P4 §15.9, GLB |
| Accessibility WCAG 2.2 AA | ✅ | P1 §6, P4 §15.2, STD |
| IA, navigation, global elements | ✅ | P1 §7, P2 §9.2, §10.13 |
| Component library + governance | ✅ | P1 §8, P4 §15.1, BP T0.10.5 |
| Grid, breakpoints, templates, z-index | ✅ | P2 §9 |
| Five states pattern | ✅ | P2 §9.5 |

## B. P0 screens (each: purpose, wireframe, components, 5 states, AR/EN copy, validation, motion, a11y, analytics)

| Screen | Status | Where |
|---|---|---|
| Sign up | ✅ | P2 §10.1 |
| Log in | ✅ | P2 §10.2 |
| MFA challenge + setup | ✅ | P2 §10.2b, §10.9.2 |
| Verify email (waiting/expired/used/invalid) | ✅ | P2 §10.3 |
| Forgot/reset password | ✅ | P2 §10.4 |
| Accept invite (signed-out, mismatch, expired, already member) | ✅ | P2 §10.5 |
| Onboarding / create workspace / first site | ✅ | P2 §10.6 |
| Today dashboard | ✅ | P2 §10.7 |
| Sites list placeholder (+ limit, archive/undo) | ✅ | P2 §10.8 |
| Settings: profile, security & sessions, language & region, appearance, members | ✅ | P2 §10.9 |
| Settings: workspace, privacy & data (export/delete), notifications | ✅ | P2 §10.14.1–3 (gap-fill) |
| Credits display (meter, page, low/zero, cost preview chip) — display only | ✅ | P2 §10.10 (ledger ⛔ → ADR-005) |
| Admin jobs | ✅ | P2 §10.11 |
| Admin users/workspaces/flags/audit log | ✅ | P2 §10.14.5, §11.42 |
| System pages 404/500/offline/429/403/maintenance/plan-limit | ✅ | P2 §10.12 |
| Command palette, switchers, notifications, help, status banner, toasts | ✅ | P2 §10.13, §10.14.6 |
| Cookie consent banner | ✅ | P2 §10.14.4 |

## C. P1+ app screens

| Screen | Status | Where |
|---|---|---|
| Site overview, audit summary/issue/page, crawl settings | 🟡 | P2 §11.1–11.5 |
| GEO readiness, schema builder, sitemap/robots inspector | 🟡 | P2 §11.6–11.8 |
| Search Console connect/performance/indexing | 🟡 | P2 §11.9–11.11 |
| Rankings, Maps grid, local listings & reviews | 🟡 | P2 §11.12–11.14 |
| GEO prompt sets, dashboard, answer viewer, citations | 🟡 | P2 §11.15–11.18 |
| Keywords research/lists/gap | 🟡 | P2 §11.19–11.21 |
| Competitors, traffic & market | 🟡 | P2 §11.22–11.24 |
| Backlinks overview/audit/gap/outreach | 🟡 | P2 §11.25–11.26 |
| Content briefs/assistant/plan/audit, social helper | 🟡 | P2 §11.27–11.31 |
| Ads research / Google Ads agent | 🟡 | P2 §11.32 |
| Reports builder/schedules/share | 🟡 | P2 §11.33–11.34 |
| Tasks, AI agents | 🟡 | P2 §11.35–11.36 |
| Integrations & AI apps (MCP), API keys | 🟡 | P2 §11.37, §11.41, MCP |
| Billing & plans (no prices) | ✅ design / 🟡 UI | PAY §8, P2 §11.38, P3 §12.3 |
| Notification center & preferences, PWA push | 🟡 | P2 §11.39, §10.14.3 |
| Agency clients, white-label, client portal | 🟡 | P2 §11.40 |
| Support/help center | 🟡 | P2 §11.43, §10.14.6 |
| Google updates tracker, Search Radar | 🟡 | P2 §11.44–11.45, P3 §12.4 |

## D. Public marketing site

| Page | Status | Where |
|---|---|---|
| Home (radar hero) | ✅ | P3 §12.1 |
| Features hub + 13 feature pages | ✅ | P3 §12.2 |
| Pricing (structure, no prices) | ✅ | P3 §12.3 |
| Free tools (8) | ✅ | P3 §12.4 |
| Blog, Academy, Case studies (empty until real) | ✅ | P3 §12.5–12.7 |
| Security & trust, Methodology, Changelog | ✅ | P3 §12.8–12.10 |
| About, Contact, Careers | ✅ | P3 §12.11 |
| Legal: Terms, Privacy, Cookies, Refunds, DPA, Subprocessors, AUP, AI disclosure, Imprint | ✅ outline (lawyer TO VERIFY) | P3 §12.12, GLB §4 |
| Status page | ✅ | P3 §12.13 |
| SEO of our own site (hreflang, RTL, sitemaps, schema, llms.txt, CWV) | ✅ | GLB §5, P4 §15.3 |

## E. Emails & notifications

| Item | Status | Where |
|---|---|---|
| Verify, reset, sign-up-existing, invite, lockout, new sign-in, password/email changed, MFA change | ✅ | P3 §13.1–13.4 |
| Weekly digest | ✅ | P3 §13.5 |
| Audit/crawl, GSC, rank/AI alerts, BYOK key, reports, low credits, billing, export, deletion | 🟡 | P3 §13.6 |
| Email engineering (RTL, text part, unsubscribe headers) | ✅ | P3 §13, BP T0.9 |

## F. Features (Rankdar + Semrush + GEO beyond)

| Group | Status | Where |
|---|---|---|
| Technical & on-page | ✅ | FPM A |
| GEO / AI visibility incl. beyond-both items | ✅ | FPM B, VAL §1 |
| Keywords, rankings & local, competitors/traffic, backlinks, content & social, ads, reporting/agency/platform | ✅ | FPM C–I |
| Rankdar items: Arabic variants, Maps grid, AI agents, WP plugin, Chrome ext, MCP, Search Radar, Google updates, AI readiness, credits+free tier, white-label, PWA, local payments | ✅ | FPM, P2 §11, P3 §12.4 |
| Semrush toolkits (SEO, AI Visibility, Traffic & Market, Local, Content, Social, Advertising, AI PR, API) | ✅ (names TO VERIFY) | FPM |

## G. Integrations

| Item | Status | Where |
|---|---|---|
| MCP server (transport, OAuth/API keys, scopes, spend caps, tool schemas, security) | ✅ | MCP §2 |
| BYOK LLMs: OpenAI, Anthropic, Gemini, Perplexity, xAI, Mistral, DeepSeek, Groq, OpenRouter, Ollama | ✅ (all TO VERIFY) | MCP §3 |
| GSC, GA4, PSI/CrUX, GBP, SERP/keyword/backlink provider, WordPress, Chrome, email, payments, Slack/Teams/webhooks | ✅ inventory | MCP §4 |

## H. Engineering, security, payments, ops

| Item | Status | Where |
|---|---|---|
| PRD: personas, user stories, AC | ✅ | PRD |
| C4, ERD outline, API contracts, flows | ✅ | ARCH |
| Tech stack ADRs (PROPOSED) | ✅ | TECH |
| Security: STRIDE, authN/Z, secrets, OWASP/ASVS, API security, data protection, supply chain, payments, abuse, LLM, privacy, IR, pen test, per-task checklist | ✅ | SEC |
| Payments: provider abstraction, data model, webhooks, idempotency, reconciliation, ZATCA/VAT (TO VERIFY) | ✅ | PAY |
| Repo structure, coding standards, env setup, CI/CD, runbook, observability | ✅ | BH |
| Programming-ready backlog with paths, contracts, AC, DB drafts | ✅ | BP |
| Global standards map, CI gates G1–G18, per-task DoD, DORA/SLO definitions, DR RPO/RTO definitions | ✅ | STD |
| Performance budgets, testing pyramid, QA rubric ≥ 9/10, UX benchmarks | ✅ | P4 §15–17 |
| Global architecture: multi-region, CDN, residency, rate limits | ✅ | ARCH §8, GLB §7 |
| Risk register | ✅ | RISK |
| Roadmap, milestones, phase DoD | ✅ | RM |
| Analytics events per screen + metric definitions | ✅ | P2 §10, VAL §6 |
| Differentiation, moat, monetization structures, GTM loops, MVP cut | ✅ | VAL |
| Languages, currencies, local payments, legal by region | ✅ (TO VERIFY) | GLB |
| Single entry prompt for instinct | ✅ | NEXT |

## I. Intentionally excluded

| Item | Reason |
|---|---|
| Credits ledger math, balance calculation, credit tables | ⛔ Othman: leave everything about the ledger → ADR-005 |
| RLS design changes | ⛔ ADR-004 awaiting Othman |
| T0.3 start | ⛔ blocked until approval |
| Prices, quotas, statistics, testimonials, logos | ⛔ never invented; config/real data only |

## J. Known open items (not gaps, decisions)
Working name/trademark check · hosting/payment provider choice (depends on legal entity) · which LLM engines first (ToS review) · whether MFA ships in P0 (p0-spec) · native Arabic copy review.

## K. Added 2026-12-03 (decisions, global copy, trial, motion, identity)
Abbreviations: DEC=decisions-2026-12-03.md · COPY=global-user-copy-system.md · CAT=catalog-seed/ (ALL-KEYS.md + JSON) · TRIAL=semrush-lp-teardown-and-trial-spec.md · MOT=motion-and-animation-spec.md · ID=signature-visual-identity-spec.md

| Item | Status | Where |
|---|---|---|
| Decisions (T-DOCS first, ADR-D01/D06/D07 recommendations, MFA P0, KSA entity, GEO engines order, name) | ✅ | DEC, TECH (appendix), MCP §6 |
| MFA/passkeys screens, gate, banner, emails, contracts | ✅ | P2 §10.15, PRD US-0.5, SEC §17, BP |
| KSA: CR, VAT, ZATCA Fatoora phases, PDPL/SDAIA, NCA ECC readiness, PSP shortlist, mada/Apple Pay/STC Pay | ✅ (TO VERIFY) | PAY §10, SEC §17, GLB §8 |
| UX-writing guide (tone per market, plain language, inclusive, no idioms, expansion budgets) | ✅ | COPY §1–3 |
| ICU plurals/gender/ordinals, bidi, numerals, dates, currency, Hijri/Gregorian | ✅ | COPY §4–5 |
| Locale fallback, rollout tiers, translation workflow, TMS, pseudo-loc, native review gate, LQA rubric | ✅ | COPY §6–8 |
| SEO/GEO glossary (AR/FR/ES/TR + EN) | ✅ | COPY §9 |
| Full seed catalog: every P0 screen, email, error, empty state, validation, toast, notification, consent, help, admin, a11y, trial, identity (541 keys AR+EN; 8 placeholder locales) | ✅ | CAT, P3 §14.3 |
| Semrush free-trial LP teardown (only what was readable; visuals TO VERIFY) | ✅ | TRIAL Part A |
| Signal theme tokens with computed contrast | ✅ | TRIAL Part B |
| Free trial: LP, flow, config (no numbers), no-card recommendation, banner, prompts, emails, abuse, funnel, PDPL consent | ✅ | TRIAL Part C, BP T1.T* |
| Premium motion system (tokens, springs, stack, tiers, choreography, 12 signature animations, per-component micro-interactions, per-screen notes, perf budgets, testing) | ✅ | MOT, BP animation AC |
| Signature identity "Observatory" (concept, 3 moodboards + recommendation, color story, typography, non-template layouts, icons/illustration, signature interactions, dashboards, empty scenes, anti-template checklist) | ✅ | ID, BP identity AC + T1.V* |

## L. Added 2026-12-03 (t571u: payments choice, free providers, naming, theme/colors, trial defaults, dashboards, global access)
Abbreviations: ADD=decisions-addendum-2026-12-03.md · NAME=naming-options.md · TOK=color-tokens.css · DASH=dashboard-and-admin-control-spec.md

| Item | Status | Where |
|---|---|---|
| Gateway comparison (Stripe, Paddle, Lemon Squeezy, Tap, Moyasar, HyperPay, PayPal): coverage, sourced fees, KSA entity, methods, 3DS, tax/ZATCA, payouts, UX | ✅ (fees only from official pages; rest TO VERIFY) | PAY §11.1 |
| Primary/secondary recommendation + router + provider-agnostic interface | ✅ | PAY §11.2–11.3, ADD A4 |
| Free AI/data provider registry, integration matrix, routing/fallback/rotation, health checks, instinct action list | ✅ (quotas/ToS TO VERIFY) | MCP §7, BP T1.F1–T6.F9 |
| 10 names + scoring + recommendation + read-only domain results + trademark actions | ✅ | NAME |
| Theme: light app + dark marketing hero | ✅ | ID §12, ADD A7 |
| Palette v2 (own hexes, AA computed), Ember demoted, CSS variables | ✅ | TOK, ID §12, TRIAL D.1 |
| Trial 7 days + PROPOSED defaults with rationale (credits display-only) | ✅ | TRIAL D.2, ADD A8 |
| Customer dashboard (overview, sites, projects, SEO, GEO, reports, team, billing, API keys, integrations, notifications) | ✅ | DASH §A |
| Super-Admin (users, workspaces, plans/trial, flags, pricing, payments, AI registry, jobs, audit, CMS, i18n editor, email templates, tickets/impersonation, abuse, SLO, BI) + RBAC matrix | ✅ | DASH §B–C, BP T1.D1–T2.D17 |
| Global access: locale detection, instant switcher with page/state kept, prefixes, hreflang, RTL, currency/number/date, cookie, fallback, bots | ✅ | GLB §9, COPY §11, CAT (i18n.*, pricing.currency.*), BP T0.I1–T1.I5 |
