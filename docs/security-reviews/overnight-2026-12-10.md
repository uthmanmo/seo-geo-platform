# Security review: overnight build, 2026-12-10 (new surfaces and hardening tests)

Author: the build agent, self-review (not an independent audit). Status: UNVERIFIED by a human reviewer. Nothing here has run on a real host.

## What was reviewed

| Surface (merged tonight)                       | Guard                                                                                                     | Test evidence                                                                                              |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /api/cron/jobs` (#235)                    | Closed (503) unless `CRON_SECRET` is 24+ characters; bearer compare is constant time; no secret in answer | `apps/web/lib/cron-jobs.test.ts`: near-miss headers, exact minimum length, blank secret, byte-length trick |
| `AI_TRACKING_LIMIT` switch (#235)              | Off unless plain ASCII digits, 1 or more                                                                  | same file: signs, exponents, hex, Arabic-Indic digits, huge numbers                                        |
| `POST /api/invites/accept` (#240)              | Same-origin, JSON only, 2 KB cap, session user only, rate limit, one answer for all invite failures       | `apps/web/lib/invite-accept.test.ts` (7 tests)                                                             |
| Resend verification (#239)                     | Rate limit, expiry, uniform answer, no real email                                                         | `packages/auth/src/resend-verification.integration.test.ts` (6 tests)                                      |
| SSRF guard (address and name checks, existing) | Blocks private, loopback, link-local, metadata, mapped and NAT64 forms, odd literals, internal names      | `packages/core/src/net/hardening.test.ts` (75 cases, new)                                                  |
| Verified-domain host rule (existing)           | Domain and `www.` only                                                                                    | same new file: userinfo tricks, lookalikes, Cyrillic homoglyph, other schemes                              |

## Result of the hardening pass

- All new negative cases passed on the first run. No code change was needed and none was made. That is a finding of "no defect found by these cases", not proof of safety.
- No production code was touched in this change. Only tests and this document were added.

## Not covered (open)

- Not run against a real host, real DNS or a real browser. Header and cookie behaviour on Vercel is TO VERIFY at deploy time.
- Rate-limit numbers (invite accept 10 per 10 minutes per user) are guesses, TO VERIFY with real traffic.
- MFA, staff roles and the short staff session are not built. MFA is item 7 of the overnight list.
- Dependency audit and the open dependency bump PR #167 were not reviewed here.
- No penetration test, no fuzzing, no review by a person.
