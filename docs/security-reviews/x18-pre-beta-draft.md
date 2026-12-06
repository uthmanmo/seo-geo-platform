# X18: pre-Closed-Beta security review (DRAFT)

Author: the build agent, self-review. **Not an independent audit.** Status: DRAFT, UNVERIFIED by a human reviewer. Written from main 489eca1 by reading code and tests and running `pnpm audit`. Crawling is off (`AUDIT_CRAWL_ENABLED=false`); nothing here touched a real site or network target.

## 1. Crawler SSRF (work order item 1): real-network review NOT done

- What exists (from reading `packages/core/src/net/safe-fetch.ts` and its test file): direct private and reserved targets blocked before any connection; DNS answers all checked, one resolution, connect to the checked IP (rebinding test, also across redirects); redirect loops and chain limit; Authorization and Cookie stripped on cross-origin redirect; body size limit; whole-chain timeout; no content-decoding (no decompression bomb path); non-GET refused; redirect policy hook (stop or predicate) used by the runner so only the verified domain or its `www.` form is followed.
- Test evidence is local and mocked, plus one local-server transport test. **No test ran against a real network, real DNS, or an IPv6-only host.** The work order asks for that; it needs an environment and the owner's go-ahead for any live crawl. TO VERIFY.
- Not reviewed here: the exact list of blocked IP ranges (read `ip.ts` against the current IANA special-purpose registry, TO VERIFY), IPv4-mapped IPv6 and NAT64 forms, cloud metadata addresses on the chosen host (host not chosen).

## 2. Threat model (item 2)

- `docs/security/threat-model-2026-12-06.md` and `threat-model-v2-additions-draft.md` exist. Not updated in this PR: audit start and live crawl are not built, so the model would describe features that do not exist. Update when the start endpoint lands.

## 3. Dependencies and SBOM (item 3)

- `pnpm audit` (all deps, run 2026-12-06): 1 moderate, esbuild <=0.24.2 (GHSA-67mh-4wv8-2f99) via `packages/db > drizzle-kit > @esbuild-kit/...`. `pnpm audit --prod`: no known vulnerabilities. So the advisory is in a dev-only path. Not fixed: the patched version is a change to the drizzle-kit chain, and any bump must follow the pin rules (exact, 14 days old). Follow-up: check whether a newer drizzle-kit drops the old loader, TO VERIFY.
- SBOM: the policy draft is in `docs/security/sbom-and-dependency-policy.md`; the tool is not chosen (owner or team decision). No SBOM is generated. No licence check was run here.

## 4. External penetration test (item 4)

Owner decision (budget, vendor). Not started.

## 5. `style-src 'unsafe-inline'` (item 5)

- It is set in `apps/web/lib/security-headers.ts` with the comment that the framework uses inline style attributes. Scripts are strict (same origin plus a per-request nonce, never `unsafe-inline`; dev-only `unsafe-eval`).
- Risk: injected inline styles can alter the page or exfiltrate through CSS in some cases; script execution is not enabled by it. Not removed here: removing it needs a check of every inline `style=` use and a nonce or hash plan, and could break pages. Follow-up item raised. Whether the framework's inline styles can take a nonce: TO VERIFY.

## Findings table

| #   | Item                              | Severity (self-rated)      | Status                      |
| --- | --------------------------------- | -------------------------- | --------------------------- |
| 1   | No real-network SSRF test         | high before any live crawl | open, blocks go-live        |
| 2   | esbuild advisory, dev only        | moderate, low exposure     | open, documented            |
| 3   | `style-src 'unsafe-inline'`       | low to moderate            | open, documented, follow-up |
| 4   | No independent review or pen test | n/a                        | owner decision              |
| 5   | No SBOM, no licence check         | n/a                        | tool choice pending         |

Acceptance in the work order (all high and critical closed) is NOT met: finding 1 stays open until a real-network review.
