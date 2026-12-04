# Security review: production guard for the all-zero encryption key

Scope: `packages/core/src/env.ts` (11 lines) and `env.test.ts`. Reviewer: the author, as a second read of the diff. Not independent.

| Threat                                                                          | Control                                                                                                                           | Evidence                                               |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Production runs with the `.env.example` placeholder key (secret exposure)       | When NODE_ENV=production, env validation fails if `ENCRYPTION_KEY_CURRENT` or `ENCRYPTION_KEY_PREVIOUS` decodes to all zero bytes | env.test.ts: rejected as current, rejected as previous |
| Secret leak in logs                                                             | The error message names the variable and never prints the value                                                                   | env.test.ts: message has the name and no value         |
| Dev and test broken by the guard                                                | Guard applies only in production                                                                                                  | env.test.ts: accepted outside production               |
| False positive on a real key                                                    | Only an all-zero key is rejected                                                                                                  | env.test.ts: one non-zero byte is accepted             |
| Tenant isolation, privilege escalation, SQL injection, SSRF, IDOR, race, replay | Not touched by this change (no queries, no network, no state)                                                                     | Diff is validation only                                |

## Three weakest design points

1. Only the all-zero placeholder is detected. A weak or reused key passes. Handled: out of scope; key generation and storage stay TO VERIFY.
2. The guard runs when env is parsed. A process that skips env validation is not protected. Handled: the app loads env through this module only (author check, not enforced by a test).
3. NODE_ENV must be set correctly in production. A wrong value turns the guard off. Handled: not handled here; deployment config is TO VERIFY.

Self-score 9.0. UNVERIFIED: real deployment values.
