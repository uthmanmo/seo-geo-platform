# AI tracking quota and manual-check metering: research and design (slice 4)

Status: research plus chosen design. Implemented as slice 4 (no network, no key, no UI, `AI_VISIBILITY_LIVE_ENABLED` stays false).
Owner decisions (WhatsApp 2026-12-09 12:10, relayed by the main agent): the hybrid model is approved. Scheduled AI tracking is a plan quota with no credit debit (Pro 30 prompts x 3 engines weekly, Agency 150 x 5, Basic none). Credits stay for manual checks, reports, audits and extra top-ups.

Method: public docs, public API docs and public open-source repositories were read for ideas only. No account, no sign-up, no purchase, and no code was copied. The design below is written from the ideas, against our own ledger (ADR-005, ADR-015).

## 1. What comparable platforms do (public sources, read 2026-12-09)

| Topic | What they publish | Source |
| --- | --- | --- |
| Idempotency of usage events | Stripe: a meter event carries an `identifier`; uniqueness is enforced within a rolling window of at least 24 hours, aimed at accidental retries. Lago: a required `transaction_id`; a repeated id is billed once; advice is to embed customer, event type and time in the id and to reuse the original id and timestamp on a retry. OpenMeter: a CloudEvents `id` plus `source`; it is better to report twice and filter duplicates than to under-report; uniqueness has a time window so keys need not be stored forever. | https://docs.stripe.com/api/billing/meter-event/create , https://stripe.dev/stripe-java/com/stripe/param/billing/MeterEventCreateParams.html , https://getlago.com/docs/guide/events/ingesting-usage , https://openmeter.io/blog/usage-deduplication |
| Quota as an entitlement with a balance | OpenMeter: a metered entitlement ties a feature's meter to grants. Usage burns grants down in priority order. Uncovered usage is overage. Access is allowed while balance remains. A soft limit allows overage, a hard limit does not. | https://github.com/openmeterio/openmeter/blob/main/openmeter/entitlement/README.md , https://openmeter.io/docs/billing/entitlements/entitlement |
| Per-period counters and reset | OpenMeter: usage periods partition usage over time, resets happen at the end of the period or by an explicit reset, rollover is a grant property. Counters are derived from the event log, with snapshots as a cache. | https://openmeter.io/docs/integrations/notifications/entitlements , https://openmeter.io/blog/launchweek-2-02-balances-grants-and-rollovers |
| Corrections and failed runs | Orb: events are never edited in place. An amendment marks the old event ignored and adds a new one. A backfill is a separate, closed batch. This keeps an audit trail. | https://docs.withorb.com/events-and-metrics/reporting-errors , https://docs.withorb.com/api-reference/event/amend-event |
| Cost caps | Metered entitlements are described as the way to limit expensive resources such as AI features, with a hard cap that stops access when the balance is used up. | https://openmeter.io/docs/billing/entitlements/entitlement , https://docs.paygentic.io/platform/billing/metered-entitlements |

## 2. Ideas taken, and what we do with each

1. Append-only usage log, counters derived from it (Orb, OpenMeter). Our ledger already works this way (ADR-005). The quota log does the same: rows are added, never changed. A failed run is undone with a void row that points to the counted row, as Orb ignores an amended event.
2. A caller-supplied idempotency key, with the same key and different content treated as a conflict (Stripe, Lago). Same rule as `credit_ledger`: same key and same content is a replay and writes nothing, same key and different content is `idempotency_conflict`.
3. Keys carry meaning (Lago advice): `track:<workspace>:<prompt>:<engine>:<ISO week>`. A retry of the same weekly sample has the same key by construction.
4. Hard limit, not soft (OpenMeter hard entitlements). A plan quota is a ceiling, not overage. A refused claim returns a reason and spends nothing. This is the cost cap.
5. Periods are explicit (OpenMeter). Period is a calendar month `YYYY-MM`, set by the Monday of the ISO week. The quota resets by the period changing. Nothing is stored or zeroed, so there is no reset job to fail.
6. Reservation before the paid call (ADR-015 and our ledger): manual checks reserve credits first, run, then commit the actual amount or release. A replayed request does not run the engine again, so a retry cannot cost real money twice.

## 3. Chosen design

### 3.1 Plan quota for scheduled tracking (no credits)

- Config, not code: `packages/config/ai-quota.defaults.json`. Basic 0 prompts, 0 engines. Pro 30 prompts, 3 engines. Agency 150 prompts, 5 engines. Env overrides `AI_QUOTA_<PLAN>_PROMPTS` and `AI_QUOTA_<PLAN>_ENGINES`.
- A tracked "slot" is one prompt on one engine. Cadence is one sample per slot per ISO week (owner decision Q1, 2026-12-09).
- Table `ai_tracking_runs` (migration 0028), append-only, RLS forced, select and insert for the app user only. Rows: `count` (a run claimed) and `void` (a run undone, `void_of` points to the count row, one void per count row).
- `claim(workspace, plan, promptId, engine, at, key)` runs under the same per-workspace advisory lock family as the ledger and refuses, in this order:
  1. plan has no tracking (limit 0)
  2. same slot already counted this ISO week (unless this is the same key: then it is a replay)
  3. a new prompt would exceed the prompt limit for the period
  4. a new engine would exceed the engine limit for the period
- Counted rows are those without a void row. So the most a workspace can ever claim in a month is prompts x engines x (ISO weeks whose Monday is in that month, at most 5). Cost is bounded by config alone: Pro at most 30 x 3 x 5 = 450 runs, Agency at most 150 x 5 x 5 = 3,750 runs a month.
- `void(workspace, key, runId, reason)` is the failed-run refund. A run that returned nothing is voided, the slot is free again that week, and nothing was ever debited from credits.

### 3.2 Manual check (credits)

- `runManualCheck(ledger, ...)`: reserve `checkPrice` (10 standard, 15 premium, from `pricing.ts`), call the engine once, then settle:
  - all samples returned: commit the full price
  - some returned: commit `ceil(price x returned / requested)`, the rest is released
  - none returned, or the engine throws: release the whole reservation, then rethrow
- Keys: `check:<checkId>:reserve`, `:commit`, `:release`, matching ADR-015.
- If the reserve is a replay, the engine is not called again.
- Insufficient credits fails before any engine call.

### 3.3 Not in this slice

- No scheduler, no queue, no real engine call, no key, no UI, no pricing page copy.
- Per-day cap on manual checks (abuse): credits already bound it. A separate daily cap is an open question for the owner.
- Extra prompt top-ups (credits or add-on): the owner decides price after measured cost.
- Reading quota for the UI ("12 of 30 prompts used"): `usage()` returns it, nothing displays it.

## 4. UNVERIFIED

- Partial-charge rule (`ceil` proportional) is my choice, not an owner decision. It is one function and easy to change.
- Period by Monday of the ISO week is my choice. Another option is the month of the Thursday (ISO rule). Either way the bound in 3.1 holds.
- The vendors' internals were not read beyond their public docs. Nothing here claims how they build it.
