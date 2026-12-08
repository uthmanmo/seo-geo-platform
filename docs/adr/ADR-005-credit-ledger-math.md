# ADR-005: Credit ledger design and math

Status: ACCEPTED (2026-12-03), with the answers recorded under "Open questions" below. Reason for the change: the owner approved both ADRs on WhatsApp on Dec 3 2026 (ADR-005 and ADR-004 content in message wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0JDRTFDMjJFMDJCMzJFQzg2NzcA, item 5 for the PROPOSED to ACCEPTED change in a separate PR), and in wamid.HBgMOTY2NTY3NzY0Njk0FQIAEhgUM0IzNTFENTMxOTdFOEIzMzZENEEA he asked that both match the implementation (adjust > 0, eight auth functions), T0.3 was implemented to match them (PR #35, merged as 8dd1d83f302e812d41c1d61a24669179b098c636), and the CI PostgreSQL 18.7 container passed the tests that prove each rule (run https://github.com/uthmanmo/seo-geo-platform/actions/runs/47184339259).

Changes from the proposed text: `adjust` must be `> 0` (no negative adjustments), enforced by a `CHECK`. All numbers (reservation default 15 minutes, maximum 24 hours, maximum amount per operation) are configuration in `packages/config/ledger.ts`, not code constants.

Sources: docs/p0-spec.md sections 5 and 5.1 and the test plan (concurrency, idempotency); docs/00-master.md section 6.8 (append-only ledger, reservations, refunds on failure, idempotent charges).

## Context

Credits are money-like. The spec defines `credit_ledger` (append-only, signed `amount`, `idempotency_key` unique per workspace) and `credit_reservations`. This ADR fixes the arithmetic, the states and the concurrency rules so tests can be written first. It also points out one contradiction in the spec text.

## Decisions

### 1. Units and sign convention

- Credits are whole units stored as `bigint`. No decimals, no floats, no rounding anywhere. Pricing to credits happens before the ledger.
- Positive `amount` adds credits, negative consumes. Per-kind rules, enforced by a `CHECK` constraint on the ledger:

| kind       | amount | meaning                                                                                                   |
| ---------- | ------ | --------------------------------------------------------------------------------------------------------- |
| `grant`    | `> 0`  | free or manual grant                                                                                      |
| `purchase` | `> 0`  | paid credits (billing is later; admin-issued in P0)                                                       |
| `reserve`  | `< 0`  | holds `R` credits for a job; amount is `-R`                                                               |
| `commit`   | `= 0`  | marks the reservation as spent; no money moves because `reserve` already deducted                         |
| `release`  | `> 0`  | returns unused credits of a reservation (cancel, failure, expiry, or the unused part of a partial commit) |
| `refund`   | `> 0`  | returns credits after a commit                                                                            |
| `adjust`   | `> 0`  | admin credit correction, requires a reason and an audit row; negative adjustments are not allowed         |

- Each operation has a hard maximum (config value `maxAmountPerOperation`, default `10^9` credits) checked in code, so `bigint` overflow is impossible in practice.

### 2. Balance (contradiction in the spec, needs approval)

Spec 5.1 says: "Available balance = sum of amount for kinds grant, purchase, refund, adjust, commit, release minus held reservations", and also says reserve writes a negative ledger row. Taken literally, a held reservation would be subtracted twice (once by its negative `reserve` row, once by "minus held reservations"), and the `reserve` kind is missing from the sum.

Decision: **available balance = `sum(amount)` over all ledger rows of the workspace.** Because `reserve` rows are already negative, held credits are already out of the balance. Held reservations are shown separately as `reserved_total = sum(amount) of reservations where status = 'held'` for the UI ("balance 80, 20 in use"). One SQL function, `credit_balance(workspace_id) returns bigint`, `SECURITY INVOKER` (RLS applies), `coalesce(sum(amount), 0)`. It is the only place that computes a balance.

Invariant (tested): balance is never negative.

If volume grows, a cached balance row per workspace updated in the same transaction can replace the sum. Not in P0.

### 3. Operations and the reservation lifecycle

States: `held -> committed | released | expired`. A reservation leaves `held` once only, using `UPDATE credit_reservations SET status = ... WHERE id = $1 AND status = 'held' RETURNING ...`. Zero rows means someone else already finished it.

- `reserve(ws, R, key, expires_at)`: take the workspace lock (section 4), compute balance, fail with `InsufficientCredits` if `balance < R`, insert the reservation (`held`), insert a ledger `reserve` row `-R` with `reservation_id`. One transaction.
- `commit(ws, reservationId, actual, key)`, with `0 <= actual <= R`: take the lock, move `held -> committed`, insert `commit` row (amount 0, `meta.actual = actual`), and if `actual < R` insert a `release` row `+(R - actual)`. The final charge is `actual`. Charging more than reserved is not allowed; the caller reserves an upper bound or makes a second reserve.
- `release(ws, reservationId, key)`: `held -> released`, insert `release` row `+R`.
- `expire`: same as release with status `expired`, key `expire:<reservationId>`, run by the 5-minute job. The job selects candidates with `FOR UPDATE SKIP LOCKED`, then runs the normal release path per reservation.
- `refund(ws, reservationId, amount, key)`: only for `committed` reservations; `amount > 0` and `amount <= (actual charge - already refunded)`, so refunds can never exceed what was charged. Inserts a `refund` row. Reservation status stays `committed`.
- `grant`, `purchase`, `adjust`: insert one row. A negative `adjust` is not allowed at all (decided, open question 1).

Per-reservation conservation (tested): the sum of ledger amounts that carry a given `reservation_id` is `-R` while held, `0` once released or expired, and `-actual` once committed (refunds are added on top and are capped by `actual`).

### 4. Concurrency

Two parallel reserves must never overspend. Decision: serialize per workspace with a transaction-level advisory lock, taken first in every balance-changing operation:

```sql
select pg_advisory_xact_lock(hashtextextended('credits:' || $workspace_id, 0));
```

Isolation stays at `READ COMMITTED`; the balance is read after the lock, so it sees every committed row. A lock-hash collision between two workspaces only adds waiting, never wrong results. Reasons for not using `SELECT ... FOR UPDATE` on the `workspaces` row: it would also block unrelated workspace edits and needs RLS visibility of that row. Reason for not using `SERIALIZABLE`: retry logic in every caller and harder tests. Advisory transaction locks were verified on embedded PG 18.6; the CI container result is recorded in ADR-002.

Commit versus expire race: both go through the lock and the `status = 'held'` guard; the loser gets `ReservationNotHeld`, which job handlers treat as non-retryable.

### 5. Idempotency

- Every write takes `idempotency_key` (1 to 200 chars). Convention: `<operation>:<job id or request id>[:<n>]`.
- Insert with `ON CONFLICT (workspace_id, idempotency_key) DO NOTHING RETURNING`. If nothing is returned, read the original row and compare a request fingerprint (`kind`, `amount`, `reservation_id`) stored in `meta`. Same fingerprint: return the original result unchanged, no new rows. Different fingerprint: raise `IdempotencyConflict` (never silently return another operation's result).
- A reserve replay returns the same `reservationId`. The replay check happens after taking the lock, so concurrent duplicates serialize and the second one becomes a replay.
- A failed attempt (for example `InsufficientCredits`) writes nothing, so the same key can be retried after the balance changes.
- Derived keys for system actions are deterministic (`expire:<reservationId>`), so a re-run job cannot double-release.

### 6. Append-only

- `BEFORE UPDATE OR DELETE` row trigger raises `ledger is append-only`. A `BEFORE TRUNCATE` statement trigger raises the same, because `TRUNCATE` skips row triggers.
- `app_user` has no `UPDATE`, `DELETE` or `TRUNCATE` privilege on `credit_ledger`. The trigger is the second wall and also stops the table owner.
- No `ON DELETE CASCADE` into the ledger: a workspace with ledger rows cannot be hard-deleted. Workspace deletion is a soft delete. (Spec already has no cascade on `credit_ledger.workspace_id`.)
- Corrections are new rows: `adjust` or `refund`, never edits.
- The append-only trigger was proven to raise on UPDATE and DELETE on embedded PG 18.6 (CI container result in ADR-002).

### 7. Audit

`adjust`, `grant` and `purchase` issued by an admin write an `audit_log` row (`credits.adjust`, actor, target ledger id, reason) in the same transaction. A missing reason is rejected.

### 8. Schema additions this ADR asks to approve (no migration yet)

1. `CHECK` constraints per kind on `credit_ledger` (table above).
2. `credit_ledger.reservation_id` references `credit_reservations(id)`; `credit_reservations` gains `finalized_at timestamptz`.
3. Index on `credit_ledger (workspace_id, created_at, id)` and on `credit_ledger (workspace_id, reservation_id)`; index on `credit_reservations (status, expires_at)` for the expiry job.
4. `credit_balance(uuid)` function and the `BEFORE TRUNCATE` trigger.

### 9. Tests, written first

- Unit (pure math, no database): per-kind sign rules, partial commit arithmetic, refund cap, maximum amounts.
- Property test: random sequences of operations; after each step `balance == sum(amount)`, `balance >= 0`, per-reservation conservation, reservation states only move forward.
- Integration on the CI container: 50 parallel reserves against a balance that covers 10 (exactly 10 succeed, balance 0, never negative); duplicate key replay returns the same result with one ledger row; same key with a different amount raises `IdempotencyConflict`; commit versus expire race has exactly one winner; append-only (UPDATE, DELETE, TRUNCATE all raise); `app_user` has no UPDATE/DELETE/TRUNCATE privilege; refunds beyond the charge are rejected; RLS isolation on both ledger tables (ADR-004).

## Open questions for the owner

1. May an admin `adjust` take a balance negative (for example a chargeback)? Decided: no. No negative adjustments.
2. Is the "balance = sum of all rows" reading (section 2) the intended one? Decided: yes.
3. Do reservations always have an expiry, and what default? Decided: required, default 15 minutes, maximum 24 hours, both as config values.
4. Approve the schema additions in section 8. Decided: approved and implemented in migrations 0000 and 0001.

## Consequences

- Balance math is one function and one invariant, easy to test and audit.
- Per-workspace serialization limits throughput of credit operations to one at a time per workspace, which is fine for P0 volumes.
- Partial commits and refunds are expressible without editing history.

## Amendment 2026-12-08: kind `period_expiry`

Owner-approved no-rollover model (WhatsApp Dec 8, 17:27 and 19:58). The kind list in section 1 gains an eighth
kind, `period_expiry`: `amount < 0`, no reservation, a reason is required (migration 0027). It removes the
unused part of a period's monthly allowance at month end; purchased credits are never expired and usage draws
from the allowance first. `adjust` is unchanged (still `> 0`, no negative adjustments). The ledger stays
append-only and the balance is still `sum(amount)`. Details and tests: docs/security-reviews/credits-debit.md.
