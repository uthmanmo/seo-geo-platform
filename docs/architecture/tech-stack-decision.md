# Tech Stack Decision — PROPOSED ADRs
Draft 2026-12-03. Status of every ADR here: **PROPOSED** (needs Othman's approval). Numbering: drafts are `ADR-D01…`; instinct assigns real numbers from the next free number in `docs/adr/` (ADR-002, ADR-004, ADR-005 already exist; **do not reuse or edit ADR-004/005**). Versions are TO VERIFY at install time (pin exact versions in lockfile; prefer current LTS/stable).
Context: the repo already exists (T0.1/T0.2 merged) as a pnpm TypeScript monorepo with strict TS, ESLint, Prettier, Vitest, secret-scan, Postgres 18 (embedded for dev, `postgres:18.7` in CI). These ADRs build on that; they do not reopen it.

## ADR-D00 — Language: TypeScript end-to-end (confirm existing choice)
**Decision.** TypeScript (strict) on Node 22 LTS for web, API, MCP and workers.
**Alternatives evaluated (focus: payments correctness, security, hiring, speed).**

| Option | Pros | Cons | Verdict |
|---|---|---|---|
| TypeScript/Node (current) | one language across UI/API/MCP (official MCP TS SDK — TO VERIFY), shared zod schemas = one source of truth for validation, huge ecosystem, payment SDKs (Stripe, Moyasar, Tap — TO VERIFY) available, already in repo | runtime type erasure (mitigate with zod at every boundary), number type is float (mitigate: integer minor units / `bigint`, decimal lib) | **Chosen** |
| Go | strong concurrency, simple deploys, great for crawler | split stack (UI still TS), duplicated schemas | consider later for a crawler microservice only if measured need |
| Python (Django/FastAPI) | ML ecosystem | split stack, weaker type guarantees | use only for optional ML jobs later |
| Java/Kotlin (Spring) | mature finance tooling | heavy for zero-budget solo agent dev | no |
| Rust | correctness | velocity, ecosystem for web/i18n | no |

**Payments correctness rules (binding):** money as integer minor units (`bigint` in TS, `bigint`/`numeric` in Postgres) + ISO currency code; no floats anywhere money flows; all payment state changes are idempotent, webhook-driven and recorded append-only; provider SDK calls wrapped behind our `PaymentProvider` interface. (Credits ledger math remains ADR-005.)

## ADR-D01 — Web framework: Next.js (App Router) — TO VERIFY version
Why: SSR/SSG/ISR for SEO of marketing site, React Server Components for small client bundles, built-in i18n routing patterns, image/font optimization, mature ecosystem. Alternatives: Remix/React Router (good, smaller ecosystem for RSC), Astro for marketing + SPA for app (two stacks), SvelteKit (team familiarity). Risk: framework churn → pin version, avoid experimental flags. Hosting-neutral (must run on Node server, not tied to one vendor).

## ADR-D02 — API layer
Option A (proposed): Route handlers in Next.js for P0–P2 calling `packages/core`; extract `apps/api` (Fastify, TO VERIFY) when load or separation requires. Contract: zod schemas → OpenAPI 3.1 (generator TO VERIFY e.g. zod-openapi). Reason: fewer moving parts for one agent under 120 s command limits. Option B: separate Fastify API from day one (cleaner boundary). instinct to recommend in plan.

## ADR-D03 — Database access: Drizzle ORM or Kysely (TO DECIDE) + SQL migrations
Both are type-safe, SQL-close, work well with RLS (`set_config` per transaction already validated in T0.2). Prisma rejected for P0 because RLS + per-transaction settings and raw SQL policies are more awkward (TO VERIFY current Prisma support). Migrations are plain SQL files reviewed in PRs; RLS policies live in migrations per ADR-004 once approved.

## ADR-D04 — Jobs/queue: Postgres-backed (pg-boss or Graphile Worker, TO DECIDE)
No Redis needed at start (zero budget, fewer services). Requirements: retries with backoff, dead-letter, scheduling (cron), idempotency key, job runs inside tenant context. Revisit if throughput measured beyond Postgres comfort.

## ADR-D05 — Auth: first-party sessions (no third-party auth SaaS at start)
Library option: Lucia-style patterns/own implementation or Auth.js (TO VERIFY maturity of each in 2026); passwords Argon2id (`@node-rs/argon2` TO VERIFY), opaque session IDs in DB (hashed), HttpOnly cookies, TOTP MFA (otpauth lib TO VERIFY), WebAuthn/passkeys P1+. OAuth 2.1 authorization server for MCP (library TO VERIFY, e.g. node-oidc-provider) in P3. Rationale: tenancy + RLS + audit need tight control; avoid vendor lock and per-MAU cost.

## ADR-D06 — UI: Tailwind CSS (tokens via CSS variables) + headless accessible primitives (Radix UI or React Aria, TO DECIDE) + Motion library (TO VERIFY bundle) + charts (Visx/ECharts/Recharts TO DECIDE; must support RTL axis and accessible tables)
Logical properties via Tailwind's `ms-/me-/ps-/pe-` utilities (TO VERIFY). Gallery: Storybook vs internal route (Part 4 §15.1).

## ADR-D07 — i18n: ICU MessageFormat via next-intl or FormatJS (TO DECIDE)
Requirements: ICU plurals incl. Arabic categories, RSC support, type-safe keys, missing-key CI check, pseudo-locales.

## ADR-D08 — Validation: zod at every boundary (HTTP, MCP, jobs, env, webhooks)
Already used for env in T0.2 (TO VERIFY). Shared schemas generate OpenAPI and MCP JSON Schemas.

## ADR-D09 — Payments provider strategy
`PaymentProvider` interface with adapters; candidates: Stripe (country/entity availability for KSA merchants TO VERIFY), Moyasar (KSA, mada/Apple Pay/STC Pay — TO VERIFY), Tap Payments (GCC — TO VERIFY), merchant-of-record (Paddle/Lemon Squeezy — TO VERIFY GCC coverage and local methods). Hosted checkout / tokenized fields only → minimal PCI scope (SAQ-A target, TO VERIFY with provider). Decision after legal entity location is known. Details: payments-architecture.md.

## ADR-D10 — Hosting & infra (TO DECIDE; zero-budget first)
Managed Postgres (Neon/Supabase/other — PG18 support and free limits TO VERIFY), app hosting on a Node-capable platform (Vercel/Fly/Render/Railway/own VPS — TO VERIFY pricing & Middle East regions), object storage S3-compatible (Cloudflare R2/Backblaze/etc. TO VERIFY), CDN (Cloudflare TO VERIFY). Infrastructure as code later (OpenTofu/Terraform). Containers built in CI only (no local Docker per environment addendum).

## ADR-D11 — Observability: OpenTelemetry + structured logs (pino TO VERIFY) + error tracker (Sentry/GlitchTip TO DECIDE; free tiers TO VERIFY)

## ADR-D12 — Testing stack: Vitest (existing), Testing Library, axe-core, Playwright (CI), Lighthouse CI, size-limit (TO VERIFY)

## ADR-D13 — Crawler
Node fetcher (undici) + robots parser + HTML parser (parse5/cheerio TO VERIFY) + optional headless render via Playwright in worker pool for JS sites (cost-controlled). SSRF guard mandatory. Polite crawling: robots.txt, crawl-delay, per-host concurrency, identifiable UA with info URL.

## ADR-D14 — Arabic text processing
Normalization for matching (hamza/alef forms, ta marbuta/ha, alef maqsura/ya, tatweel and diacritics removal) in `packages/i18n/arabic` with exhaustive tests; never mutate displayed text; ICU collation per ADR-002 decision for sorting.

---
## Recommendations recorded 2026-12-03 (Othman delegated the choice "by global standards"; final approval still his)
- **ADR-D01 → RECOMMENDED: Next.js App Router** (pin exact stable version at install, TO VERIFY), Node runtime, `output` suitable for any Node host, no experimental flags, `app/[locale]` routing.
- **ADR-D06 → RECOMMENDED: Tailwind CSS (v4, TO VERIFY) + React Aria Components + Motion.** Reasons: React Aria ships accessible behaviors + internationalized date/number handling + RTL support (TO VERIFY current docs); Tailwind logical utilities; tokens as CSS variables. Fallback: Radix Primitives. Charts: Visx (TO VERIFY) for full RTL/a11y control.
- **ADR-D07 → RECOMMENDED: next-intl** (ICU; RSC-compatible, TO VERIFY) + FormatJS CLI for message validation/extraction + `Intl.*` for formatting; pseudo-locales `en-XA`, `ar-XB`.
- **ADR-D05 update:** MFA in P0 = TOTP + recovery codes + WebAuthn passkeys (library e.g. SimpleWebAuthn — TO VERIFY maintenance/licence). Mandatory for Owner/Admin/staff (see decisions-2026-12-03.md #2).
- **ADR-D09 update:** Legal entity KSA → direct PSP first (KSA provider: Moyasar/Tap/HyperPay/Stripe — availability & features TO VERIFY), MoR optional for global tax later.
