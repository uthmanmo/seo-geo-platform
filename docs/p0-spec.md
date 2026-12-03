P0 Foundations: Detailed Build Spec
Companion to the Project Blueprint (AI-Era SEO + GEO Platform). Paste this together with Blueprint Sections 1, 2, 8, 11 and 20. Scope: Phase P0 only. Do not build anything from P1 onward.
0. Instructions to the coding agent
1.  Read this file fully. Produce a plan first (files to create, migrations, tests) and wait for approval.
2.  Work task by task (Section 12). After each task: run lint, typecheck, tests; show output; commit.
3.  Anything about external limits, pricing, versions or law that you are not certain of: write TO VERIFY in the code comment or docs and stop; do not guess.
4.  Never hand-roll cryptography or session logic. Use well-maintained libraries.
5.  Security rules in Section 9 override convenience.
1. P0 goal and definition of done
Goal. A deployed, secure, empty-but-real SaaS shell: users can sign up, verify email, create a workspace, switch language (Arabic RTL / English), see a credits balance, and trigger a test background job. All later phases plug into it.
Done when all are true:
• New user: sign up, verify email, log in, create workspace, invite a member (email link), log out all devices.
• Cross-tenant access test suite passes (a user can never read another workspace's rows).
• Credits ledger works: grant, reserve, commit, refund, idempotent retries, balance correct under concurrency.
• Background job (test job) runs with retry, backoff and dead-letter, and shows status in UI.
• Arabic RTL and English both render correctly on every P0 screen; language switch persists.
• CI blocks merges on failing lint, types, tests, dependency audit, secret scan.
• Preview deploy per PR and a staging environment are live.
• Security headers and rate limits verified by automated tests.
• Docs updated: README, docs/00-master.md, docs/conventions.md, data dictionary, runbook stubs, ADR-001 to ADR-005.
2. Technology choices (verify versions before pinning)
Concern
Choice
Notes
Language
TypeScript (strict)
Node LTS
Monorepo
pnpm workspaces + Turborepo
TO VERIFY current stable versions
Web/API
Next.js (App Router)
Server components, route handlers
DB
PostgreSQL (Neon or Supabase free tier)
Keep provider-agnostic
ORM/migrations
Drizzle ORM + drizzle-kit
SQL migrations committed; reviewed
Validation
Zod
Shared schemas client/server
Auth
Auth.js or Better Auth (decide in ADR-001)
Do not hand-roll; email+password and Google OAuth
Password hashing
Argon2id via maintained library
Never bcrypt-with-low-cost, never SHA
Queue
pg-boss (Postgres-backed)
No extra infrastructure
i18n
next-intl
Arabic + English, ICU messages
UI
Tailwind CSS (logical properties) + shadcn/ui
RTL via dir attribute
Email
Resend or Brevo (free tier)
Behind an EmailProvider interface; TO VERIFY limits
Logging
Pino (JSON)
Redaction list for secrets
Errors
Sentry free
PII scrubbing on
Tests
Vitest, Playwright, Testcontainers or a test DB

CI
GitHub Actions

Local env
Docker Compose (Postgres, Mailpit)

Record each choice as an ADR with alternatives considered.
3. Repository layout
repo/
  apps/
    web/                 # Next.js app (UI + API routes)
    worker/              # Node process running pg-boss workers
  packages/
    core/                # domain logic (credits, workspaces, jobs), no framework imports
    db/                  # drizzle schema, migrations, RLS SQL, db client
    ui/                  # design system components
    i18n/                # message catalogs (ar, en), helpers
    config/              # eslint, tsconfig, tailwind presets
    providers/           # interfaces + adapters (EmailProvider only in P0)
  docs/
    00-master.md  conventions.md  data-dictionary.md
    adr/  runbooks/  threat-model.md
  .github/workflows/
  docker-compose.yml
  AGENTS.md
Rules: packages/core never imports from apps/*. Web and worker both import core and db. All external services are used only through packages/providers interfaces.
4. Environment variables
All validated at startup with Zod; app refuses to boot on missing or malformed values. Provide .env.example with no real secrets.
Variable
Purpose
DATABASE_URL
Pooled app connection
DATABASE_URL_DIRECT
Direct connection for migrations
APP_URL
Canonical base URL
AUTH_SECRET
Session/signing secret (random, 32+ bytes)
ENCRYPTION_KEY_CURRENT, ENCRYPTION_KEY_PREVIOUS
Envelope/field encryption keys (rotation support)
GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
OAuth login
EMAIL_PROVIDER, EMAIL_API_KEY, EMAIL_FROM
Transactional email
SENTRY_DSN
Error tracking
LOG_LEVEL
Logging
TURNSTILE_SITE_KEY, TURNSTILE_SECRET
Bot challenge on signup (or equivalent; TO VERIFY)
5. Database schema (P0)
Conventions: UUID primary keys (gen_random_uuid()), created_at/updated_at timestamptz, snake_case, every tenant-owned table has workspace_id.
-- identity
create table users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  email_verified_at timestamptz,
  password_hash text,                 -- null if OAuth-only
  display_name text,
  locale text not null default 'ar' check (locale in ('ar','en')),
  is_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table oauth_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  provider text not null,
  provider_account_id text not null,
  unique (provider, provider_account_id)
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  token_hash text not null unique,    -- store hash, never the raw token
  user_agent text,
  ip_hash text,                       -- hashed, not raw IP
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table email_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete cascade,
  email citext not null,
  purpose text not null check (purpose in ('verify_email','reset_password','invite')),
  token_hash text not null unique,
  workspace_id uuid,                  -- for invites
  role text,                          -- for invites
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- tenancy
create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_by uuid not null references users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table memberships (
  workspace_id uuid not null references workspaces(id) on delete cascade,
  user_id uuid not null references users(id) on delete cascade,
  role text not null check (role in ('owner','admin','member','viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- credits (append-only ledger)
create table credit_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  kind text not null check (kind in ('grant','purchase','reserve','commit','release','refund','adjust')),
  amount bigint not null,             -- signed; positive adds credits, negative consumes
  reservation_id uuid,                -- links reserve/commit/release
  idempotency_key text not null,
  reason text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key)
);

create table credit_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id),
  amount bigint not null check (amount > 0),
  status text not null check (status in ('held','committed','released','expired')),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- audit
create table audit_log (
  id bigint generated always as identity primary key,
  workspace_id uuid,
  actor_user_id uuid,
  action text not null,               -- e.g. 'auth.login', 'member.invite', 'credits.adjust'
  target_type text,
  target_id text,
  ip_hash text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- feature flags
create table feature_flags (
  key text primary key,
  enabled boolean not null default false,
  rollout_percent int not null default 0 check (rollout_percent between 0 and 100),
  workspace_allowlist uuid[] not null default '{}'
);
pg-boss creates its own schema for jobs. Add a thin job_runs view or table only if the UI needs history; do not duplicate pg-boss state.
5.1 Ledger rules
• Available balance = sum of amount for kinds grant, purchase, refund, adjust, commit, release minus held reservations. Define one SQL function credit_balance(workspace_id) and test it.
• Reserve: insert credit_reservations (held) and a reserve ledger row with negative amount, in one transaction, only if balance covers it (lock the workspace row for update or use a serializable transaction).
• Commit: mark reservation committed; no extra deduction (the reserve already deducted).
• Release or expiry: insert a release row with positive amount, mark reservation released/expired.
• Every write takes an idempotency_key; replaying the same key returns the original result and never double-charges.
• Make credit_ledger append-only: a trigger raises an error on update and delete.
• A scheduled job expires stale reservations.
5.2 Row-Level Security
Enable RLS on every tenant table (memberships, credit_ledger, credit_reservations, audit_log, and all future tenant tables).
alter table credit_ledger enable row level security;
create policy tenant_isolation on credit_ledger
  using (workspace_id = current_setting('app.workspace_id', true)::uuid);
Application wrapper: every request that touches tenant data runs in a transaction that first executes select set_config('app.workspace_id', $1, true) (transaction-local, safe with connection pooling), after verifying the user's membership in application code. The app database role must not be a superuser and must not bypass RLS. Add a test that deliberately omits the setting and expects zero rows.
6. Authentication and sessions (requirements)
• Signup: email + password (min length 12, check against a breached-password list or API; TO VERIFY provider) or Google OAuth. Bot challenge on signup. Email verification required before creating a workspace.
• Login: constant-time comparison, generic error messages, throttling per IP and per account (progressive delay), lockout notifications by email.
• Sessions: random 256-bit token in an httpOnly, Secure, SameSite=Lax cookie; store only its hash; sliding expiry plus absolute max lifetime; rotate on login and privilege change; "log out all devices" revokes every session row.
• Password reset: single-use, short-lived token (hash stored), invalidates other sessions on success.
• Invite flow: owner/admin creates invite token bound to email, role, workspace; accepting requires matching verified email.
• MFA (TOTP) is P0.5 stretch: design the tables now (user_mfa), implement if time allows; mandatory before P2 (Search Console tokens).
• CSRF protection for state-changing routes; origin checks.
• All auth events written to audit_log.
7. Background jobs
• Worker process (apps/worker) subscribes to pg-boss queues.
• Job conventions: payload validated with Zod; deterministic singletonKey where duplicates must be avoided; retry limit with exponential backoff; dead-letter queue; handlers idempotent.
• P0 jobs: system.test_job (sleeps, optionally fails to demonstrate retry), credits.expire_reservations (every 5 minutes), auth.cleanup_expired_tokens (daily), email.send (via EmailProvider).
• UI: a simple admin-only page listing recent jobs by state, retry button for dead-lettered jobs.
• Tenant fairness hook: queue names and priority fields reserved for later per-workspace concurrency limits.
8. i18n, RTL and design system
• Default locale Arabic; English alternative; locale stored on user and in a cookie for anonymous visitors; <html lang dir> set from locale.
• Message catalogs in packages/i18n (ICU plurals; Arabic has six plural forms: zero, one, two, few, many, other). CI check: every key exists in both languages.
• Use only logical CSS properties (margin-inline-start, padding-inline, text-align: start); a lint rule or review checklist bans physical left/right in new code.
• Numbers and dates via Intl with locale; provide a user setting for Latin vs Arabic-Indic digits.
• Fonts: choose an Arabic-capable family with good Latin pairing; self-host; subset; font-display: swap.
• Mixed-direction text (URLs, brand names inside Arabic sentences): wrap with <bdi> or dir="auto" where needed; add a visual test.
• Design tokens (colors, spacing, radius, typography) as CSS variables; light and dark themes; WCAG 2.2 AA contrast; focus rings; reduced-motion support.
• Core components: Button, Input, Select, Dialog, Toast, Table, Tabs, EmptyState, Skeleton, Badge, DropdownMenu, LanguageSwitcher, WorkspaceSwitcher. Each has a Storybook (or equivalent) page in both directions.
9. Security requirements for P0 (must pass)
• Security headers on all responses: strict Content-Security-Policy (nonces, no unsafe-inline scripts), Strict-Transport-Security, X-Content-Type-Options: nosniff, Referrer-Policy, Permissions-Policy, frame-ancestors 'none'. An automated test fetches pages and asserts them.
• Rate limiting on auth, email-sending and credit endpoints (store counters in Postgres or an optional Redis-compatible store; behind an interface).
• Input validation with Zod on every route; output encoding by framework; no dangerouslySetInnerHTML without sanitization review.
• Authorization: one central requireMember(workspaceId, minRole) function used by every tenant route; ESLint rule or test that flags routes missing it.
• Secrets: loaded from environment only; Pino redaction for authorization, cookie, password, token, apiKey; never log request bodies on auth routes.
• Field-level encryption helper in packages/core/crypto (AES-256-GCM or libsodium secretbox, versioned key id in ciphertext, rotation supported). Unit-tested with test vectors. Not used for user data in P0, but built and tested now because P2/P3 depend on it.
• Safe-fetch utility stub in packages/core/net (SSRF protection: DNS resolve, block private/loopback/link-local/metadata ranges for IPv4 and IPv6, re-validate after redirects, size and time limits). Full test suite now; the crawler in P1 may only fetch through it.
• Dependency hygiene: lockfile committed, pnpm audit in CI, Dependabot/Renovate weekly, avoid package versions published in the last 14 days.
• Secret scanning in pre-commit (gitleaks or equivalent) and in CI.
• security.txt and a security contact page.
• Backups: enable provider automated backups; document restore steps in docs/runbooks/restore.md; do one restore drill before declaring P0 done.
10. Observability
• Structured JSON logs with request ID propagated from web to jobs.
• Sentry for web and worker, with release tags and PII scrubbing.
• Health endpoints: /healthz (liveness) and /readyz (DB and queue reachable).
• Basic metrics: queue depth, job failure rate, auth failure rate, p95 latency (via logs or provider dashboards).
• Uptime monitor on staging and production (free tier).
11. CI/CD
• Workflow on every PR: install, lint, typecheck, unit tests, integration tests (ephemeral Postgres), build, pnpm audit, secret scan, i18n key parity check, migration lint (no destructive change without an explicit -- allow-destructive comment).
• Preview deployment per PR; staging deploys on merge to main; production deploys by manual approval.
• Migrations run in the deploy pipeline using DATABASE_URL_DIRECT; use expand/contract for any change touching live columns.
• Branch protection: required checks, one review (self-review checklist when solo), no direct pushes to main.
12. Ordered task list
Each task: implement, test, document, commit. Do not start a task until the previous one is green.
ID
Task
Acceptance
T0.1
Init monorepo, TypeScript strict, ESLint, Prettier, commit hooks, AGENTS.md, docs/ skeleton
pnpm install && pnpm lint && pnpm typecheck pass
T0.2
Docker Compose (Postgres, Mailpit), env validation (Zod), .env.example
App refuses to boot with bad env; local stack starts with one command
T0.3
packages/db: Drizzle setup, initial migration from Section 5, RLS SQL, ledger trigger
Migrations apply on clean DB; RLS test passes; rollback documented
T0.4
packages/core/crypto and packages/core/net (safe-fetch) with full unit tests
Encryption round-trip and rotation tests; SSRF suite blocks private IPs, redirects to internal IPs, DNS rebinding case
T0.5
Auth: signup, email verify, login, logout, logout-all, reset, Google OAuth
E2E tests for every flow; throttling test; tokens stored hashed
T0.6
Workspaces, memberships, roles, invites, requireMember guard, RLS wrapper
Cross-tenant negative test suite passes
T0.7
Credits ledger service, balance function, reserve/commit/release, expiry job
Concurrency test (parallel reserves never overspend); idempotency replay test
T0.8
pg-boss worker app, test job, retry/backoff/dead-letter, admin job list page
Failing job retries then lands in dead-letter; UI shows state
T0.9
EmailProvider interface + adapter + templates in Arabic and English
Emails render correctly RTL in Mailpit; SPF/DKIM/DMARC documented for domain
T0.10
i18n, RTL layout, theme tokens, core components, language switcher
Visual checks in both directions; key parity CI check
T0.11
App shell: sign-in/up pages, onboarding (create workspace), dashboard with credits balance, settings (profile, sessions, language, members)
Playwright E2E happy path in both languages
T0.12
Security headers, rate limiting, audit log writes
Header assertion test; rate-limit test; audit rows verified
T0.13
Observability: logging redaction, Sentry, health endpoints, uptime check
Redaction unit test; /readyz fails when DB is down
T0.14
CI pipeline, preview and staging deploys, secret scan, audit, migration lint
Failing check blocks merge; staging reachable
T0.15
Docs: data dictionary, threat-model.md (STRIDE for P0 surface), ADR-001 to 005, runbooks (deploy, rollback, restore, rotate-secrets), restore drill
Reviewer can deploy from docs alone
Suggested ADRs: 001 Auth library; 002 ORM and migrations; 003 Queue (pg-boss vs alternatives); 004 Multi-tenancy and RLS approach; 005 Ledger design.
13. Test plan (P0)
• Unit: crypto, safe-fetch, ledger math, balance function, role checks, i18n helpers.
• Integration (real Postgres): RLS isolation (positive and negative), ledger concurrency, idempotency, migration up/down, job retry.
• E2E (Playwright): signup to workspace creation, invite acceptance, password reset, logout-all, language switch in both directions, credits display.
• Security tests: authz matrix across roles, brute-force throttling, session fixation attempt, CSRF attempt, header assertions, XSS payload in profile fields, SSRF suite.
• Accessibility: automated axe checks on core pages in both directions plus a manual keyboard pass.
• Resilience: kill the worker mid-job and confirm the job is retried; simulate email provider failure and confirm graceful retry.
14. Threat model notes for the P0 surface
Asset
Threat
Control in P0
User accounts
Credential stuffing, phishing
Argon2id, throttling, breach check, email alerts, MFA planned
Sessions
Theft, fixation
Hashed tokens, rotation, httpOnly/Secure cookies, revoke-all
Tenant data
Cross-tenant read/write
RLS plus application guard plus negative tests
Credits
Double spend, race conditions, tampering
Append-only ledger, idempotency keys, transactional reserve, admin adjustments audited
Email flows
Token guessing, enumeration
Random single-use hashed tokens, generic responses, rate limits
Secrets
Leakage in repo/logs
Env-only, redaction, secret scanning
Dependencies
Supply chain
Lockfile, audit, delayed adoption of new releases
Availability
Abuse of signup or jobs
Bot challenge, rate limits, queue limits
15. Out of scope for P0
Crawler, Search Console, GEO runs, payments/billing integration (ledger only, grants issued manually or by admin), public API, white-label, teams beyond basic roles, mobile apps.
16. Prompts for the agent
Kickoff. "Read AGENTS.md, Blueprint sections 1, 2, 8, 11, 20, and this P0 spec. Do not write code yet. Reply with: (1) any ambiguities or TO VERIFY items, (2) your implementation plan for T0.1 to T0.3, (3) the exact commands you will run to verify each task."
Per task. "Implement T0.N exactly as specified. Write tests first for security and money logic. Run lint, typecheck and tests and paste results. List files changed and any deviation from the spec, and add an ADR if a decision changed."
Security review (after T0.6, T0.7, T0.12). "Review the diff as an adversarial security reviewer against Blueprint Section 11 and OWASP ASVS Level 2. List findings by severity with concrete fixes and add failing tests that reproduce each issue."
Closing P0. "Verify every item in Section 1 Definition of Done with evidence (test names, screenshots, command output). Produce a P0 completion report and a list of known risks before we start P1."
End of P0 spec v1.0.
