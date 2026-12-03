# Security Architecture — Rasad
Draft 2026-12-03. Pre-build + backend. References: OWASP ASVS (current version TO VERIFY, target Level 2), OWASP Top 10 (current edition TO VERIFY), PCI DSS v4.x (TO VERIFY), NIST SP 800-63B for passwords (TO VERIFY). Tenant isolation design = **ADR-004 (PROPOSED, not changed here)**. Credits ledger = **ADR-005 (not touched)**.

## 1. Assets & trust boundaries
Assets: user accounts & sessions; workspace data (sites, audits, GSC data, GEO answers, reports); BYOK provider keys; OAuth tokens (GSC, GBP); API/MCP keys; payment references (no card data); admin powers; audit log; source code & CI secrets.
Boundaries: browser ↔ web/API; AI client ↔ MCP; API ↔ DB; worker ↔ external sites (untrusted HTML); worker ↔ LLM/SERP providers; payment provider ↔ webhook endpoint; CI ↔ GitHub; staff ↔ admin console.

## 2. Threat model (STRIDE)

| Threat | Example | Controls |
|---|---|---|
| **S**poofing | credential stuffing; session theft; forged webhooks; fake MCP client | rate limits + lockout + breached-password check; MFA; HttpOnly/Secure/SameSite cookies; session rotation on login/privilege change; webhook HMAC/signature verification + timestamp tolerance; OAuth PKCE, exact redirect URI match |
| **T**ampering | editing another tenant's data; replaying payment webhooks; modified job payloads | server-side authZ every request; RLS per ADR-004; idempotency keys + event-ID dedupe; signed job payload refs (IDs, not data) |
| **R**epudiation | admin adjusts data, denies it | append-only audit log (DB trigger pattern already validated in T0.2) with actor, reason, IP coarse, request ID |
| **I**nformation disclosure | account enumeration; IDOR; logs leaking keys; prompt-injection exfiltration; SSRF to cloud metadata | neutral auth responses; opaque IDs + tenant-scoped queries; log redaction + tests; untrusted-content wrapper; SSRF guard (deny private, loopback, link-local, metadata, re-check after DNS/redirect); encryption at rest |
| **D**enial of service | crawl bombs, huge pages, zip bombs, expensive GEO runs, login floods | per-IP/user/key/workspace limits; response size/time caps; max pages per crawl; queue concurrency caps; cost preview + spend caps; edge protection (CDN WAF TO DECIDE) |
| **E**levation of privilege | Viewer → Admin; app connects as superuser; staff tools abused | RBAC checks centralised in `packages/core/authz`; app_user non-owner role (T0.2 guard); admin requires staff role + re-auth + reason; no superuser connections at runtime |

## 3. Authentication
- Passwords: min length per p0-spec (12 proposed, TO VERIFY), no composition rules, breached-password check via k-anonymity API (HIBP Pwned Passwords range API — ToS TO VERIFY), Argon2id with parameters from OWASP Password Storage Cheat Sheet (TO VERIFY), pepper in secret manager (optional).
- Sessions: 256-bit random opaque ID; store only SHA-256 hash; idle + absolute timeouts (values per p0-spec, TO VERIFY); rotate on login, password change, MFA change; revoke all on reset (opt-in default ticked); list & revoke in Settings.
- Cookies: `__Host-` prefix, `HttpOnly; Secure; SameSite=Lax; Path=/`.
- MFA: TOTP (RFC 6238), recovery codes (hashed, single-use), WebAuthn/passkeys P1+; MFA required for staff/admin always, for workspace Owners optional → recommended.
- Lockout: progressive delays + temporary lock after N failures (per p0-spec); alert email; avoid permanent lock (DoS vector).
- Email verification + email change double confirmation (old + new address notified).
- Tokens (verify/reset/invite): random, hashed at rest, single-use, short expiry, bound to purpose.

## 4. Authorization
- **RBAC** roles Owner/Admin/Editor/Viewer (permission matrix lives in `packages/core/authz/permissions.ts`, tested exhaustively with a table-driven test).
- **ABAC** conditions on top: resource.workspace_id = context.workspace_id; staff flag; API key scopes; plan entitlements (from config).
- **Tenant isolation:** defense in depth = app-level checks + Postgres RLS per **ADR-004** (FORCE RLS, non-owner `app_user`, per-transaction tenant setting — as validated in T0.2). Cross-tenant admin reads go through a separate audited path.
- Deny by default; every route declares required permission (lint/test fails if missing).

## 5. API & web security
- Input validation: zod at every boundary; reject unknown fields on writes; size limits on bodies/uploads; URL validation + normalization (IDN → punycode).
- Output encoding: React escaping; no `dangerouslySetInnerHTML` except sanitized Markdown (DOMPurify-class sanitizer TO VERIFY) with allow-list.
- CSRF: SameSite=Lax + synchronizer/double-submit token on state-changing cookie-auth requests; API keys/Bearer exempt.
- CORS: deny by default; allow-list exact origins; no credentials with wildcard.
- Headers: CSP (nonce-based `script-src`, `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`), HSTS (preload after stability), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` minimal, COOP/CORP where compatible.
- Rate limiting: token buckets per IP (edge), per user, per API key, per workspace; stricter on auth, free tools, invite sending; `429` + `Retry-After`.
- File uploads (avatars, CSV): type sniffing, size cap, re-encode images, store outside web root, signed URLs.
- Open redirect prevention (`returnTo` same-origin allow-list).
- Webhooks out (P4+): HMAC signatures, timestamp, retries, no internal URLs (SSRF guard).

## 6. Data protection
- In transit: TLS 1.2+ (1.3 preferred) everywhere incl. DB connections (`sslmode=verify-full` where provider supports).
- At rest: provider disk encryption + **application-level envelope encryption** for BYOK keys, OAuth refresh tokens, MFA secrets (data key per record or per workspace, wrapped by KMS key — KMS choice TO DECIDE; local dev uses a dev-only key from env, never committed).
- PII inventory: email, name, IP (store coarse/hashed where possible), user agent, avatar; GSC data (business data). Data map maintained in `docs/security/data-map.md`.
- Retention: per data type schedule (values TO DECIDE with lawyer): sessions, auth tokens, audit logs, raw crawl HTML, AI answers, logs. Deletion jobs + export.
- Logging: redaction middleware for `authorization`, `cookie`, `password`, `token`, `key`, `secret` fields; test proving redaction.
- Backups: encrypted, restore tested per release cycle (runbook).

## 7. Secrets management
- Never in repo, chat, logs or issues (secret-scan already in pre-commit + CI from T0.1/T0.2; exemption marker is line-scoped and tested).
- Runtime secrets in the hosting provider's secret store / secret manager (TO DECIDE); CI secrets in GitHub Actions encrypted secrets with environment protection for deploy.
- GitHub token for instinct: fine-grained, single repo, minimal permissions, expiring (environment addendum §8).
- Rotation procedure documented per secret; on suspected leak: revoke → rotate → audit → incident note.

## 8. Supply chain
- pnpm lockfile committed; `pnpm install --frozen-lockfile` in CI; review new deps (maintainers, downloads, provenance, license) — like the embedded-postgres review in T0.2.
- GitHub Actions pinned by full commit SHA; `permissions:` least privilege per workflow; no `pull_request_target` with checkout of untrusted code.
- Container images pinned by digest (as done for postgres:18.7).
- SBOM generated in CI (CycloneDX tool TO VERIFY); `pnpm audit` (or OSV-Scanner TO VERIFY) gate on high/critical with documented exceptions; Dependabot/Renovate PRs reviewed (existing dependabot branch untouched until Othman decides).
- Signed commits/tags optional P1; branch protection on main (required CI, no force push).
- Dev-only packages (embedded-postgres) restricted to devDependencies with guard test (exists).

## 9. Payments security (detail in payments-architecture.md)
- **No card data ever touches our servers**: hosted checkout or provider-hosted fields/tokenization only → target PCI DSS SAQ-A scope (TO VERIFY with chosen provider/QSA).
- Webhooks: verify signature (provider-specific scheme TO VERIFY), check timestamp tolerance, dedupe by provider event ID (unique index), process idempotently in a job, respond 2xx fast.
- Idempotency keys on all outgoing create/charge/refund calls.
- Amounts computed server-side from price catalog; never trust client amounts/currency.
- Separate restricted API keys for payments, least privilege.
- Reconciliation job compares provider records vs ours daily; mismatches alert.
- Refund/cancel actions require role + audit log; staff refunds need reason.

## 10. Abuse & fraud
Free tools: rate limits, CAPTCHA after threshold (provider TO VERIFY), block crawling of private IPs, cap pages; sign-up abuse: disposable-email heuristics (list source TO VERIFY), velocity checks, free-credit grants (if any, per ADR-005/price config) gated on email verification; outreach features under Acceptable Use Policy (no spam), sending only from user's own mailbox; payment fraud: provider's risk tools (3-D Secure/mada flows per provider), chargeback handling runbook; MCP/API: per-key spend caps and anomaly alerts.

## 11. LLM / AI-specific security
Prompt injection (crawled pages, competitor content, AI answers) treated as untrusted data with explicit wrappers; agents cannot perform side-effecting tools without user confirmation; tool allow-list per agent; output filtering for secrets; no BYOK key ever sent to the browser or to a different provider; model outputs labelled; user data sent to providers disclosed per provider (privacy page).

## 12. Privacy compliance (TO VERIFY with lawyer; see global-market-and-i18n.md §4)
GDPR/UK GDPR, KSA PDPL, UAE PDPL, others: lawful basis register, DPA, subprocessors list, DSAR workflow (export/delete within legal deadlines TO VERIFY), consent manager, cross-border transfer mechanisms, breach notification timelines (TO VERIFY per law) wired into incident response.

## 13. OWASP Top 10 mapping (category names per 2021 edition; update to current edition TO VERIFY)

| Category | Our controls |
|---|---|
| A01 Broken Access Control | central authz, RLS (ADR-004), deny-by-default, IDOR tests |
| A02 Cryptographic Failures | TLS, envelope encryption, Argon2id, no custom crypto |
| A03 Injection | parameterized queries only (lint ban on string SQL), zod, output encoding |
| A04 Insecure Design | threat model per feature, abuse cases in PRD |
| A05 Security Misconfiguration | headers baseline test, env validation (T0.2), least-privilege CI |
| A06 Vulnerable Components | lockfile, audit gate, SBOM, pinned Actions/images |
| A07 Identification & Auth Failures | §3 |
| A08 Software & Data Integrity | signed webhooks, pinned deps, protected branches |
| A09 Logging & Monitoring Failures | audit log, structured logs, alerts, request IDs |
| A10 SSRF | SSRF guard with tests (DNS rebinding, redirects, IPv6, decimal IPs) |

ASVS L2 checklist file `docs/security/asvs-l2.md` tracked per phase (each requirement: status, evidence, owner).

## 14. Incident response
Severity levels (SEV1–SEV3 definitions in runbook), on-call = Othman + instinct reports initially, steps: detect → triage → contain (revoke keys/sessions, flags off) → eradicate → recover → notify (users/regulators per law, TO VERIFY timelines) → post-mortem (blameless, in `docs/incidents/`). Status page update templates AR/EN.

## 15. Security testing & pen-test plan
Every PR: secret scan, dep audit, lint security rules, unit/integration security tests (authz matrix, RLS as app_user, CSRF, headers, redaction, SSRF). Each phase: OWASP ZAP baseline scan against staging (TO VERIFY tooling), manual review of new attack surface. Before public launch and before billing goes live: external pen test (vendor TO DECIDE; budget TO DECIDE) or reputable crowdsourced program; `security.txt` + responsible disclosure policy from P1.

## 16. Per-task security checklist (copy into every task report)
- [ ] New inputs validated with zod; size limits set
- [ ] AuthZ permission declared and tested (allowed + denied cases)
- [ ] Tenant context set; RLS test as app_user passes (when DB touched)
- [ ] No secrets/PII in logs, errors, fixtures, screenshots
- [ ] Rate limit applied where abuse possible
- [ ] Outbound fetch through SSRF guard
- [ ] New dependency reviewed (maintainer, license, provenance) and pinned
- [ ] Headers/CSP unaffected or updated with test
- [ ] Secret scan clean on staged diff and before push
- [ ] Threat-model note (1–3 lines) added to PR description

---
## 17. Updates 2026-12-03
- **MFA (P0):** TOTP + recovery codes + WebAuthn passkeys; mandatory for Owner/Admin/staff; step-up re-auth for sensitive actions; MFA changes always emailed and audited (Part 2 §10.15). Passkey implementation: verify origin/RP ID, user verification required, attestation `none` by default, store credential public key + sign counter.
- **KSA entity:** primary privacy law = **PDPL** (Royal Decree M/19, amended — TO VERIFY) + Implementing Regulations and **SDAIA** rules: register as controller if required on the National Data Governance Platform (TO VERIFY), lawful basis and privacy notice in Arabic, data-subject rights, **cross-border transfer rules** (Transfer Regulation — TO VERIFY) → keep data map of where each provider stores data, prefer providers with KSA/GCC regions for sensitive customers; **breach notification to SDAIA within the legal deadline (TO VERIFY, reported as 72 hours)** and to affected individuals when required; DPO appointment criteria TO VERIFY. NCA Essential Cybersecurity Controls (ECC) applicability for private-sector SaaS is TO VERIFY (mandatory for government entities and their vendors) — keep an ECC-aligned controls map as readiness. Payment data handled only by the SAMA-licensed PSP (TO VERIFY licensing) via hosted checkout.
- **GDPR/others** still apply for EU/global users (global-market-and-i18n.md §4).
