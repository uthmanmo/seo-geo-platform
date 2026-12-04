# Security review: T0.11 step 5b, credits balance on the workspace pages

Scope: `apps/web/lib/{credits-service,credits-balance}.ts`, the credits and today pages, and the credits package import change.

## Behaviour

- `Ledger.balance(workspaceId)` runs with a system workspace context and does not check users. The page therefore calls it only after `getWorkspaceContext(ws)` has proven the signed-in user is a member of that workspace, and passes the workspace id from the membership row, never an id from the URL or query.
- The read is read-only. No reserve, commit or grant is reachable from the web app.
- A failed read, a negative balance or a non-integer gives no balance on the page. The page never shows a made-up or stale number.
- Digits default to Latin (`latn`); the user setting for Arabic-Indic digits arrives with settings (spec: p0-spec section on numbers).
- The credits package now imports `.ts` files so Next can bundle it (same mechanical change as auth; 3 import lines in `src`, plus the test file). No behaviour change; the 25 ledger integration tests pass.

## Negative tests (real)

- A workspace the user does not belong to ends in 404 and the ledger is never called.
- The ledger is called once, with the membership workspace id, for a member.
- A rejected read, `-5` and `1.5` give no balance.

## Known gaps

- The web app holds a second pg pool (max 4) per process for the ledger and one for tenancy and one for auth. Pool sizing and connection limits are a T0.12/T0.14 deployment item.
- Balance is a sum computed on each request; no cache (fine at P0 volume, TO VERIFY under load).
- Reserved (held) credits are not shown; only the balance.
- Page tests mock the services; no browser end-to-end test yet (T0.15).
