# Threat model update, 2026-12-06 (code at ea0e175 and later)

This is a new dated file. `docs/security/threat-model.md` (written at commit 32c514f) stays as it was. Where the two disagree, this file is newer. Same status: written by the author from the code, not independently reviewed. Anything not tested in a deployed environment is TO VERIFY (no deployed environment exists yet).

## What changed since 32c514f

| Earlier statement | Now | Evidence |
| --- | --- | --- |
| Admin staff area is fixtures only | Staff area is gated. All `/admin/*` pages return 404 unless the signed-in user has a verified email and is listed in `staff_members` (migration 0019, `apps/web/lib/staff.ts`) | `docs/security-reviews/g1-staff-gate.md` |
| Login, logout, password change and reset are not audited | Audited in 0010 and 0020: login, logout, logout all, password set and remove, sign-up, verify and reset requests, first verification, OAuth link, failed login (existing account, one row per minute), and staff grant, update, revoke, truncate | `docs/security-reviews/g2-auth-audit-rows.md`, `packages/auth/src/audit-rows.integration.test.ts` |
| Login throttle is in memory, per process | Counters live in PostgreSQL (`PgRateLimiter`, `apps/web/lib/rate-limits.ts`) | `rate-limit.integration.test.ts` |
| Crawler engine is out of scope | The audit engine and the safe fetcher exist (`packages/core/src/net/safe-fetch.ts`, `audit-runner.ts`, `audit-job.ts`). It cannot run: `AUDIT_CRAWL_ENABLED` is `false` in code and nothing creates a run or sends the queue job | `docs/reviews/baseline-2026-12-06-ea0e175.md` |
| 28 SECURITY DEFINER functions | One more: `auth_record_login_failure` (0020) | `schema.integration.test.ts` list |

## New or changed threats

| Threat | Where | Control in place | Gap |
| --- | --- | --- | --- |
| Elevation of privilege: becoming staff | `staff_members` | No grant for `app_user`; read only through `auth_is_staff(uuid)`; owner role changes only; every change writes an audit row, also manual SQL (trigger) | Trigger records a database login, not a person. A superuser can disable the trigger. No second factor or short session for staff. No staff roles |
| Repudiation: failed sign-in attempts | `auth.login_failed` | One row per user per 60 seconds, existing accounts only, no row for unknown emails, keyed hash of the IP | A spread-out guessing attack still writes one row per account per minute. No cleanup job (ADR-011 sets 90 days) |
| Tampering and SSRF: the crawler | `safe-fetch.ts`, `audit-runner.ts` | Private and special address blocking, redirect checks, size and time limits, own crawler token required when enabled, run only for a verified site (database rule in 0018), global switch off | Redirect and politeness policy (P1-02A to C) not built. SSRF review on a real network not done. No run creation or allowlist code yet, so "owner site only" has no mechanism |
| Denial of service: queue errors hidden | pg-boss `error` event | The worker logs the event through the redacting logger (`apps/worker/src/boss-errors.ts`) | The install CLI (`installQueues`) still ignores the event. Log shipping off the host is not built |
| Information disclosure: provider terms | `sv_*` tables | Provider catalog and licence register are global read-only; legal-flagged providers cannot be enabled; a trigger only notifies | Terms and risk levels are still to verify and to review by a lawyer |
| Spoofing: password guessing | login and reset | Database counters per account and per IP, argon2, lockout mail | Turnstile not wired. No MFA for customers or staff |

## Still not covered

Payments and webhooks, provider keys, file upload, the public API, MCP, admin impersonation, backups and their encryption (ADR-011 sets daily encrypted off-host copies, kept 14 days, monthly restore test; not built), network and host hardening, hosting. Each needs its own model when built.
