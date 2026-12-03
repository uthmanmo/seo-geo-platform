# System Architecture (pre-build) — Rasad
Draft 2026-12-03. Respects the instinct environment addendum (no Docker locally, embedded Postgres for dev, `postgres:18.7` container in CI, 120 s command limit). Tenancy/RLS: **see ADR-004 (PROPOSED) — not redefined here.** Credits ledger: **see ADR-005 — not defined here.** Technology names marked TO VERIFY/TO DECIDE are proposals for ADRs in adrs-proposed.md.

## 1. C4 Level 1 — System context
```
[SMB owner / marketer / agency / developer] --HTTPS--> [Rasad web app + public site]
[AI clients: Claude, ChatGPT, Gemini CLI, Cursor…] --MCP (OAuth/API key)--> [Rasad MCP server]
[Rasad] --OAuth--> [Google Search Console]   [Rasad] --HTTPS--> [PSI/CrUX]
[Rasad] --BYOK keys--> [LLM providers: OpenAI, Anthropic, Gemini, Perplexity, xAI, Mistral, Groq, OpenRouter…]
[Rasad] --platform/BYOK--> [SERP/keyword/backlink data provider (TBD)]
[Rasad] --> [Email provider]  [Rasad] --> [Payment provider (later)]  [Rasad crawler] --HTTP--> [Customer & competitor websites]
[Staff] --> [Admin console]
```

## 2. C4 Level 2 — Containers

| Container | Responsibility | Tech (proposed) |
|---|---|---|
| `apps/web` | Marketing site + app UI (SSR/SSG), i18n/RTL | React meta-framework (Next.js TO VERIFY in ADR-D01) |
| `apps/api` (may live inside web initially) | REST `/api/v1`, auth, sessions | Node 22 + TypeScript; framework TO DECIDE |
| `apps/mcp` | MCP server (Streamable HTTP) | official MCP TypeScript SDK (TO VERIFY version) |
| `apps/worker` | Background jobs: crawl, audits, GEO runs, reports, emails | Node worker + Postgres-backed queue (TO DECIDE ADR-D04) |
| `packages/core` | Domain services (one service layer for web/API/MCP) | TS |
| `packages/db` | Schema, migrations, query layer, RLS tests | Postgres 18; query builder/ORM TO DECIDE (ADR-D03) |
| `packages/ui` | Tokens, components, gallery | per Part 4 §15.1 |
| `packages/i18n` | Catalogs, ICU, locale utils, Arabic normalization | — |
| `packages/providers` | Email, LLM, SERP, storage adapters (interfaces + fakes) | FileEmailProvider exists (T0.2) |
| Postgres | System of record, queue, sessions | managed provider TO DECIDE (Neon/Supabase limits TO VERIFY) |
| Object storage | Crawl snapshots, PDFs, exports | S3-compatible (TO DECIDE) |
| CDN/edge | Static assets, marketing cache | TO DECIDE |

## 3. C4 Level 3 — Key components (inside api/worker)
Auth (passwords Argon2id, sessions, MFA, lockout) · Tenancy context (sets workspace context per request/job for RLS per ADR-004) · Workspaces & members · Sites · Credits read API (display only; ledger per ADR-005) · Price catalog (config) · Jobs (enqueue, retry, dead-letter, idempotency) · Crawler (fetcher with SSRF guard, robots parser, renderer optional via Playwright in workers TO DECIDE, parser, checks engine) · GEO runner (prompt sets, provider adapters, mention/citation extractor, variance stats) · Reports (template → HTML → PDF; RTL) · Notifications (email, in-app, push) · Audit log · Feature flags · Rate limiter · Observability middleware.

## 4. Data model outline (ERD, conceptual — exact columns in migrations after ADR-004/005 approval; NOT for T0.3 now)
```
user (id, email citext uniq, name, password_hash, email_verified_at, locale, numerals, theme, tz, mfa…)
session (id, user_id→user, created_at, last_seen_at, ip_coarse, ua, revoked_at)
auth_token (id, user_id, kind[verify|reset|invite|email_change], token_hash, expires_at, used_at)
workspace (id, name, slug uniq, audience, market, default_locale, region_tag, created_at, archived_at)
membership (workspace_id, user_id, role[owner|admin|editor|viewer])  PK(workspace_id,user_id)
invite (id, workspace_id, email, role, invited_by, expires_at, accepted_at, revoked_at)
site (id, workspace_id, url, domain_punycode, display_name, market, archived_at)
credit_* (defined by ADR-005 — omitted here)
job (id, workspace_id?, queue, type, status, attempts, payload_redacted, error, created_at, started_at, finished_at, idempotency_key)
audit_log (id, actor_user_id, workspace_id?, action, target, reason, ip_coarse, created_at)  append-only
feature_flag (key, rules json)   api_key (id, workspace_id, prefix, hash, scopes[], spend_cap, expires_at, last_used_at, revoked_at)
-- P1+: crawl, page, issue, issue_instance, audit_run, geo_check
-- P3+: provider_key (encrypted), prompt_set, prompt, geo_run, ai_answer, mention, citation
-- P2+/P5+: gsc_connection, keyword, keyword_metric(source, as_of), rank_observation(partitioned)
-- P4+: report, report_schedule, task, content_brief
```
Conventions: UUID ids (version TO DECIDE), `created_at/updated_at timestamptz`, soft-delete via `archived_at` (zero-delete culture), every tenant table has `workspace_id` (RLS per ADR-004), money/credits never float, text `citext` for emails, Arabic collation ICU per ADR-002 decision.

## 5. API contracts outline (`/api/v1`, OpenAPI generated; error envelope per Part 4 §15.7)
Auth: `POST /auth/signup`, `POST /auth/login`, `POST /auth/logout`, `POST /auth/verify`, `POST /auth/verify/resend`, `POST /auth/password/forgot`, `POST /auth/password/reset`, `POST /auth/mfa/enroll|verify|disable`.
Me: `GET/PATCH /me`, `GET /me/sessions`, `DELETE /me/sessions/{id}`, `POST /me/sessions/revoke-others`.
Workspaces: `GET/POST /workspaces`, `GET/PATCH /workspaces/{ws}`, `GET /workspaces/{ws}/members`, `PATCH/DELETE /workspaces/{ws}/members/{userId}`, `POST /workspaces/{ws}/invites`, `DELETE /invites/{id}`, `GET /invites/{token}`, `POST /invites/{token}/accept|decline`.
Sites: `GET/POST /workspaces/{ws}/sites`, `PATCH /sites/{id}`, `POST /sites/{id}/archive|restore`.
Credits (display): `GET /workspaces/{ws}/credits/balance`, `GET /workspaces/{ws}/credits/activity?cursor=`, `GET /price-catalog` — response shapes aligned with ADR-005 once approved.
Jobs: `GET /jobs/{id}`; Admin: `GET /admin/jobs`, `POST /admin/jobs/{id}/retry|cancel` (reason required).
Later: `/sites/{id}/audits`, `/geo/prompt-sets`, `/geo/runs`, `/integrations/gsc`, `/reports`, `/api-keys`.
Cross-cutting headers: `X-Request-Id` (echo), `Idempotency-Key` (POST that creates paid work), `RateLimit-*`/`Retry-After`, `Accept-Language` (only for messages; data is locale-neutral).

## 6. Tenancy & security notes
Tenancy enforcement, roles, FORCE RLS and app_user role follow ADR-004 (PROPOSED, awaiting Othman). This doc only requires: every request/job sets the tenant context before any query; no code path uses a superuser/owner connection at runtime (already guarded by tests per T0.2/environment addendum §4); admin cross-tenant access goes through an audited, separate service path.

## 7. Key flows (sequence summaries)
- Sign-up → create user + verify token (hash) → email adapter → verify → session → onboarding → workspace + Owner membership.
- Paid action (P1+): UI requests cost preview → user confirms → API creates job with Idempotency-Key → credits handled per ADR-005 → worker runs → result + notification.
- GEO run: prompt set × engines × N runs → provider adapter (BYOK key decrypted in worker) → store answers → extract mentions/citations (deterministic matching + optional classifier) → aggregate stats with variance.

## 8. Global-scale considerations
- **Multi-region:** start single region (choice TO DECIDE; latency to GCC vs cost; providers' Middle East regions TO VERIFY). Design for later: stateless app tier, region tag on workspace, region-aware storage buckets, queue per region for crawl/GEO workers, global read-only marketing via CDN.
- **CDN:** all static assets + marketing pages cached at edge; app HTML not cached; signed URLs for private files.
- **Data residency:** enterprise option to pin a workspace's data to a region (e.g. KSA in-Kingdom hosting) when a provider and legal review support it (TO VERIFY). Implies per-region database later; avoid cross-region joins in design (workspace is the shard key).
- **Rate limits:** layered — edge (IP), API (user/key/workspace token buckets), provider (per provider/key concurrency + backoff), crawler (per target host politeness, robots crawl-delay respected). Limits values in config, tuned by measurement.
- **Scaling DB:** indexes per query plan reviews, partition time-series tables, read replica for reports, archive old raw answers to object storage.
- **Resilience:** idempotent jobs, retries with jitter, dead-letter queue, circuit breakers per external provider, graceful degradation (show cached data with "as of").
- **Cost control (zero-budget):** BYOK for expensive calls, caching provider responses with TTL + `as_of`, free tiers only where ToS allows.
