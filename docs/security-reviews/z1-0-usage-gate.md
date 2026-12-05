# Security review: quota gate, usage recorder, provenance writer (Z1.0)

Scope: `packages/db/src/sv-usage.ts` (no migration). Reviewer: the author, not independent. It reads and writes `sv_provider_bindings`, `sv_provider_usage` and `sv_data_provenance` only through the caller's tenant transaction, so row level security applies.

## What it adds

- `allow`: deny by default. No binding, a negative or non-finite estimate, any cost above zero in free mode, an unknown cost in paid mode, a cost above the per-run cap, or a month's recorded spend plus the estimate above the monthly cap all deny. An optional per-provider unit limit comes from config, no number is built in.
- `recordUsage` and `saveProvenance`: parameterised inserts, no string-built SQL. The workspace comes from the caller, and the database refuses a row whose workspace differs from the transaction's.
- No network call, no provider SDK, no payment code. Nothing here can make a binding paid or raise a cap: that stays with the owner role in the database.

## Negative tests (real PostgreSQL, as app_user)

No binding denied. Free mode with cost above zero denied. Negative, NaN and infinite estimates denied. Paid: unknown cost, above per-run cap, and above the monthly cap denied. Last month's spend and another workspace's spend are not counted. Unit limit counts this month and that provider only. A usage row for another workspace is refused (42501). A plain member cannot write usage or provenance (42501), a job can. Unknown provider refused by the foreign key (23503). A bad precision label refused (23514). Provenance without a subject throws. File: `packages/db/src/sv-usage.integration.test.ts`.

## Known gaps

- The gate and the recorder run in separate transactions. Two simultaneous calls can both pass the gate, so the monthly cap is a guard rail, not a lock. The hard rule (free mode has zero caps) stays in the database.
- Nothing calls these hooks yet except tests: no provider exists and the registry is not wired into a route or job.
- Month windows are UTC calendar months. The owner may want billing-cycle windows later.
