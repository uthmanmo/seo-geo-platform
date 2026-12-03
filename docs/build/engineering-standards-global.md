# Global Engineering Standards & Merge Gates — Rasad
Draft 2026-12-03. Maps our practices to recognized standards. Standard versions/titles are **TO VERIFY** at the source; targets marked TO DECIDE are set by Othman after baseline measurement — none invented here.

## 1. Standards map

| Area | Standard (TO VERIFY current version) | How we apply it | Where |
|---|---|---|---|
| App security verification | OWASP ASVS (target Level 2) | requirement tracker `docs/security/asvs-l2.md`, per-phase review | security-architecture.md |
| Secure development lifecycle | NIST SP 800-218 SSDF (PO/PS/PW/RV practice groups) | PO: roles, rules in AGENTS.md; PS: protect code (branch protection, secret scan, signed artifacts); PW: threat model, reviews, tests, secure defaults; RV: vuln intake (security.txt), triage, fix SLAs (TO DECIDE) | build-handbook.md, security-architecture.md |
| Top risks | OWASP Top 10, OWASP API Security Top 10, OWASP Top 10 for LLM Applications | mapping table + LLM untrusted-content rules | security-architecture.md §11, §13 |
| ISMS readiness | ISO/IEC 27001 / SOC 2 (Trust Services Criteria) — **readiness only, no certification claimed** | keep evidence from day one: access reviews, change management (PRs), incident log, risk register, asset/data map, vendor list, backup tests | risk-register.md, docs/security/ |
| Accessibility | WCAG 2.2 AA | axe gates + manual audits | Part 1 §6, Part 4 §15.2 |
| App design | The Twelve-Factor App | config in env (validated by zod, T0.2), stateless processes, backing services as attached resources, dev/prod parity (embedded PG vs PG container same major), logs as event streams, admin processes as one-off jobs | system-architecture.md |
| Delivery performance | DORA four key metrics (deployment frequency, lead time for changes, change failure rate, time to restore) + reliability | measured from GitHub/CI data once CD exists; no targets until baseline | §4 |
| Reliability | SLI/SLO/error budgets (Google SRE practice) | SLIs: availability, latency, job success, freshness of data; SLOs TO DECIDE after baseline; error-budget policy: when exhausted, feature work pauses for reliability | Part 4 §15.4 |
| Versioning | Semantic Versioning 2.0.0 | apps tagged `vX.Y.Z`; public API versioned in path; MCP tool schemas versioned | build-handbook.md §7 |
| Commits | Conventional Commits 1.0.0 | commitlint in hooks/CI (TO VERIFY tooling) | build-handbook.md §2 |
| Branching | Trunk-based development | short-lived branches (one task), merge to main via PR, feature flags for incomplete work, no long-lived release branches | — |
| Decisions | ADRs (Nygard format) | `docs/adr/`, status PROPOSED/ACCEPTED/SUPERSEDED | tech-stack-decision.md |
| Testing | Test pyramid + coverage gates | coverage thresholds per package (TO DECIDE; proposal: high on `packages/core`/`i18n`, measured not chased on UI); mutation testing optional later | Part 4 §15.5 |
| Performance | Core Web Vitals (LCP, INP, CLS "good" thresholds at p75 — TO VERIFY at web.dev) + bundle budgets | Lighthouse CI + size-limit + RUM | Part 4 §15.3 |
| Supply chain | SLSA (target Build Level 2→3 path, TO VERIFY level definitions), OpenSSF Scorecard (TO VERIFY), SBOM (CycloneDX/SPDX) | pinned Actions by SHA, pinned images by digest, provenance attestations for build artifacts (GitHub artifact attestations TO VERIFY), SBOM per build | security-architecture.md §8 |
| Infrastructure | Infrastructure as Code (OpenTofu/Terraform — TO DECIDE) | all cloud resources declared in repo after hosting ADR; drift checks; no click-ops in prod | tech-stack-decision.md ADR-D10 |
| DR/backup | RPO (max acceptable data loss) / RTO (max acceptable downtime) definitions | values TO DECIDE per data class (e.g. user/workspace data vs raw crawl caches); backups encrypted, off-site copy, restore drill on a schedule TO DECIDE; documented in runbook | build-handbook.md §7 |
| API | OpenAPI 3.1, RFC 9457 Problem Details (consider aligning our error envelope — TO DECIDE), IETF RateLimit headers draft (TO VERIFY) | contract tests | Part 4 §15.7 |
| i18n | Unicode CLDR, ICU MessageFormat, BCP 47 language tags, Unicode Bidi (UAX #9) | i18n package | Part 4 §15.9 |
| Privacy | GDPR, KSA PDPL, UAE PDPL (TO VERIFY with lawyer) | privacy-by-design checklist per feature | global-market-and-i18n.md §4 |
| Payments | PCI DSS v4.x (scope minimization, SAQ-A target — TO VERIFY) | hosted checkout only | payments-architecture.md |

## 2. Code review rules
- Every change via PR; CI must be green; PR description: what/why, linked task, screenshots (4 variants for UI), QA rubric, security checklist, threat-model note, deletions/overwrites, TO VERIFY list.
- Reviewer (Othman or delegated reviewer) checks: correctness vs AC, tests meaningful (not just coverage), security checklist truthfulness, no scope creep, docs updated.
- Size: aim for reviewable PRs (split if very large — size guideline TO DECIDE); no mixed refactor + feature.
- No self-merge of security-sensitive changes (auth, RLS, payments, secrets, CI permissions) without Othman's explicit OK.

## 3. CI quality gates (must ALL pass before merge)

| # | Gate | Tool (TO VERIFY) | Fails when |
|---|---|---|---|
| G1 | Format | Prettier check | diff exists |
| G2 | Lint | ESLint (+ jsx-a11y, boundaries, no-literal-strings), stylelint (logical props, tokens only) | any error |
| G3 | Types | `tsc --noEmit` strict | any error |
| G4 | Unit tests + coverage | Vitest | failure or coverage below package threshold (TO DECIDE) |
| G5 | Integration (real PG 18.7 container, app_user) | Vitest | failure |
| G6 | Contract | zod/OpenAPI + MCP schema snapshot | breaking change without version bump |
| G7 | i18n catalog parity | `scripts/catalog-check.ts` | missing key/placeholder mismatch |
| G8 | Token contrast | `scripts/contrast-check.ts` | pair below WCAG AA |
| G9 | Build | `pnpm build` | failure |
| G10 | Bundle budgets | size-limit | over budget without approved exception |
| G11 | E2E + axe | Playwright + axe-core | failure or serious/critical violation |
| G12 | Visual regression (when enabled) | Playwright screenshots | unapproved diff |
| G13 | Lighthouse CI (marketing/auth routes) | LHCI | below budgets (TO DECIDE) |
| G14 | Dependency audit | pnpm audit / OSV-Scanner | high/critical without documented exception |
| G15 | Secret scan | existing script (line-scoped exemptions) | any finding |
| G16 | SBOM + provenance | CycloneDX + attestations | generation fails |
| G17 | Commit/PR hygiene | commitlint, PR template check | non-conventional commits / missing sections |
| G18 | Migrations safety (when DB changes) | migration lint (TO VERIFY tool) + RLS tests | unsafe op without expand/contract note |

## 4. Definition of Done — per task (checklist pasted into every PR)
- [ ] Acceptance criteria met, each with evidence
- [ ] Tests written first; unit/integration/E2E as applicable; all CI gates G1–G18 (applicable) green on final commit; CI run link pasted
- [ ] QA rubric (Part 4 §17) self-score ≥ 9.0/10 with evidence; no blocker failing
- [ ] Security checklist (security-architecture.md §16) completed truthfully
- [ ] a11y: keyboard + screen reader notes; axe clean (UI)
- [ ] i18n: AR + EN keys, RTL/LTR screenshots, light/dark (UI)
- [ ] Performance budgets respected for touched routes
- [ ] Logs/observability added for new flows; no PII/secrets
- [ ] Docs: STATE.md, README/ADR/runbook updated; TO VERIFY items listed
- [ ] Deletions/overwrites reported (zero-delete culture)
- [ ] Secret scan run on staged diff and before push
- [ ] Nothing touches ADR-004/ADR-005/ledger or starts T0.3 unless Othman approved

## 5. Metrics we will track (definitions only)
DORA: deployment frequency = prod deploys per period; lead time = first commit → prod; change failure rate = deploys causing incident/rollback ÷ deploys; time to restore = incident start → resolved. Quality: escaped defects per release, flaky test count, a11y violations per release, CWV p75 per route. Security: open vulns by severity and age, mean time to remediate.
