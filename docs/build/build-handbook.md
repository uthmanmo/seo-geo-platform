# Build Handbook — how instinct builds Rasad
Draft 2026-12-03. Binding together with `AGENTS.md` + environment addendum. If anything here conflicts with AGENTS.md or docs/p0-spec.md, those win; report the conflict.

## 1. Repo structure (target; existing T0.1/T0.2 layout wins where it already differs — do not move files without a plan approved by Othman)
```
seo-geo-platform/
├─ AGENTS.md                      # rules + environment addendum
├─ README.md
├─ docs/
│  ├─ 00-master.md  p0-spec.md  STATE.md
│  ├─ adr/                        # ADR-002, ADR-004 (ACCEPTED 2026-12-03), ADR-005 (ACCEPTED 2026-12-03), new ADRs
│  ├─ product/                    # prd.md, feature-parity-matrix.md, value-add-differentiation.md, roadmap-and-dod.md
│  ├─ design/                     # ui-ux-brand-content-spec-v1-part1..4.md, coverage-checklist.md
│  ├─ architecture/               # system-architecture.md, tech-stack-decision.md, payments-architecture.md, mcp-and-ai-integrations.md, global-market-and-i18n.md
│  ├─ security/                   # security-architecture.md, asvs-l2.md, data-map.md
│  ├─ build/                      # build-handbook.md, build-plan-tasks.md, risk-register.md
│  └─ incidents/
├─ apps/
│  ├─ web/                        # Next.js (ADR-D01): app/[locale]/(marketing|auth|app)/…
│  ├─ worker/
│  └─ mcp/                        # P3
├─ packages/
│  ├─ core/  db/  ui/  i18n/  providers/  config/  testing/
├─ scripts/                       # db:dev, secret-scan, contrast-check, catalog-check
└─ .github/workflows/             # ci.yml (exists), later deploy.yml
```

## 2. Coding standards
- TypeScript strict (exists); no `any`/`as` casts without `// reason:` comment; `unknown` at boundaries + zod parse.
- Functions small and pure where possible; domain logic in `packages/core`, never in React components or route handlers.
- Errors: typed `AppError { code, messageKey, httpStatus, details }`; never throw strings; map to error envelope.
- Naming: files kebab-case, React components PascalCase, hooks `useX`, tests `*.test.ts(x)` beside source, E2E in `apps/web/e2e`.
- Imports: no deep imports across packages (use package entry); ESLint boundaries rule (TO VERIFY plugin).
- SQL: parameterized only; migrations forward-only with reviewed down-notes; every new query on large tables has an index plan note.
- UI: tokens only; logical CSS; strings from catalog; every interactive element keyboard-accessible; 5 states.
- Commits: Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `chore:`); one task per branch `tX-Y-short-name`; PR template with QA rubric + security checklist.
- Comments explain *why*; docs updated in the same PR.

## 3. Environment setup (per environment addendum)
Facts: Node 22, pnpm via corepack, git, embedded PostgreSQL via npm, Playwright headless Chromium; **no Docker/root/apt**; ~120 s per command; machine may restart → GitHub repo is the source of truth.
Session start: `cat docs/STATE.md && git log -10 --oneline && git status`.
Install in steps < 100 s: `corepack enable` → `pnpm install --frozen-lockfile` (split by filter if slow: `pnpm install --filter @x/...`).
DB: `pnpm db:dev` (embedded PG 18.6, exists from T0.2); never rely on it surviving between calls — scripts must be re-entrant (start-if-not-running, idempotent migrations).
Email: FileEmailProvider → `./tmp/mail/*.html`.
Tests locally: unit + integration in chunks; E2E smoke only; heavy Playwright in CI.

## 4. CI/CD
CI (exists, extend): lint → typecheck → unit → integration (postgres:18.7 by digest, app_user role) → build → catalog check (AR/EN key parity) → contrast check (tokens) → bundle size → Playwright E2E + axe (CI) → visual regression (when gallery exists) → `pnpm audit`/OSV → secret scan → SBOM artifact. All Actions pinned by SHA, `permissions: contents: read` default.
CD (later, after hosting ADR): main → staging auto-deploy; production via manual approval (GitHub environment protection) + migration step run before app rollout (expand/contract pattern); preview deployments per PR if host supports (TO VERIFY).
"Green" = CI green on the final commit (addendum §7); paste run link.

## 5. Testing strategy
See Part 4 §15.5 (pyramid + gates). Additional rules: test names describe behavior (`it('rejects invite for removed member')`); fixtures in `packages/testing` with factories; fake providers for email/LLM/SERP/payment; time controlled with fake clock; Arabic test strings included in every text-processing test; RLS tests always as app_user.

## 6. Security checklist
Per-task checklist: security-architecture.md §16 (paste into every PR). Phase-level: ASVS L2 tracker.

## 7. Release & runbook
Release: version tag `vMAJOR.MINOR.PATCH`, changelog entry AR/EN, migration notes, feature flags for gradual rollout, rollback = redeploy previous build + flags off (migrations backward-compatible for one release).
Runbook entries (create `docs/runbook/*.md` as features ship):

| Alert / situation | First steps |
|---|---|
| Error rate spike | check latest deploy → flag off / rollback → trace by request_id |
| DB connections exhausted | check slow queries, pool size config, long transactions |
| Queue backlog / dead-letters | inspect admin jobs, pause producer, fix, retry with reason |
| External provider failing | circuit breaker open? show cached data banner; notify users if prolonged |
| Suspected secret leak | revoke/rotate, audit usage, incident note |
| Webhook signature failures (billing) | check secret rotation, provider status; never disable verification |
| Email bounces/complaints | check SPF/DKIM/DMARC, suppress list |
| Restore from backup | documented steps, tested quarterly (target) |

## 8. Observability
See Part 4 §15.4. Implementation order: request ID middleware (P0) → structured logger with redaction (P0) → error tracker (P0/P1) → OTel traces (P1) → metrics & alerts (P1) → RUM web-vitals (public launch).

## 9. Working agreement with Othman (unchanged rules)
Plan first and wait for approval; one task at a time; tests before code; run secret scan before every push; never paste or ask for secrets in chat (vault flow only); report every deletion/overwrite; mark external facts TO VERIFY; no claims without real output; CI link for every "done"; **no T0.3, no ledger/ADR-005 work, no ADR-004 changes until Othman approves**.
