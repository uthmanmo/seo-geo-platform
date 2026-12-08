# Security review: credits debit for audits

Date: 2026-12-08. Scope: reserve, charge and release credits around one audit run. Everything runs
only when the crawl switch is on (it stays false in main).

## Model (owner-approved)

- One credit per page that was fetched, returned 200 HTML and was analyzed.
- Failed fetches, redirects, blocked pages and non-200 pages cost nothing.
- A failed or canceled run is free. Only a completed run is charged.

## Flow

1. After the run is claimed and verified, the worker reserves the page cap (one key per run). If the
   balance is short, the run ends as failed with code insufficient_credits and nothing is fetched.
2. After the crawl the worker commits the analyzed count (never more than reserved) and the ledger
   releases the rest. If the crawl throws, the commit is 0.

## Threats and tests

| Threat                                   | Control                                                      | Test                                                                          |
| ---------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Crawl without paying                     | reserve happens before the first fetch                       | audit-job.test: refuses, fetches nothing; worker integration: poor workspace  |
| Double charge on retry                   | fixed idempotency keys per run, replay is a no-op            | ledger integration tests (existing)                                           |
| Charge for failed or canceled work       | settle 0 unless completed                                    | audit-job.test cancel and throw; worker integration: canceled run is free     |
| Charge above reservation                 | min(analyzed, reserved) and ledger rejects actual > reserved | ledger tests (existing)                                                       |
| One workspace spending another's credits | every ledger call is scoped to the job's workspace id        | worker integration: second workspace's run leaves the first balance untouched |
| Unverified site consumes credits         | refusal happens before reserve                               | audit-job.test                                                                |

## Known gaps

- Month-end expiry is built (migration 0027, below) but not wired to a scheduler or to payments, and the
  monthly grant (grantMonthlyCredits, allowances from CREDITS_MONTHLY_<PLAN> config) is not wired
  either. Expiry for period P must run before the grant for P+1.
- The reserve uses the worker's page cap, not a per-plan cap: there is no billing or plan model yet.
- If the worker dies mid-run, the reservation stays held until it expires (existing expireStale).

## Display (Dec 8)

- The audit results page reads the run's commit entry (`runCreditsCharged`, select only, scoped by workspace and RLS) and shows it as "Credits used". No new write path. A run without a commit entry shows no line. Test: sv-audit-read integration (value, null, cross-workspace).

## Month-end expiry (Dec 8, owner-approved: no rollover)

New ledger kind `period_expiry` (migration 0027). The ledger stays append-only: expiry is one new
negative row, nothing is edited. ADR-005 is unchanged for `adjust` (still > 0 only); this is a separate
kind. DB rules (CHECK): amount < 0, no reservation, a non-blank reason.

Service: `Ledger.expirePeriod(workspace, { period, maxAmount, actorUserId })` under the per-workspace
advisory lock writes -min(balance, maxAmount), key `monthly:<period>:expiry` (one per workspace and period),
plus an audit row `credits.period_expiry`. `expireMonthlyCredits` passes the plan allowance as maxAmount.

| Threat                                          | Control                                                     | Test                                                  |
| ----------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------- |
| Balance driven negative                         | amount capped by the balance read under the lock            | ledger integration: caps, race with reserves          |
| Expiring credits held for a running audit       | held credits are already out of the balance, so not touched | ledger integration: open reservation stays usable     |
| Expiring purchased credits                      | capped at the period allowance                              | ledger integration: 500 purchased stay                |
| Double expiry on retry                          | fixed key per period, replay writes nothing                 | ledger integration: replay, one row                   |
| Same key, different actor                       | fingerprint check raises idempotency_conflict               | ledger integration                                    |
| Positive, zero, reservation-bound or reasonless | CHECK constraints                                           | schema integration: period_expiry shape               |
| Editing or deleting an expiry row               | append-only trigger, no UPDATE/DELETE grant                 | ledger integration: app_user and superuser refused    |
| Another workspace's balance touched             | every call scoped to one workspace id, RLS on insert        | existing cross-workspace tests, workspace-scoped call |

Open items (not decided by the owner, so not assumed as fact):

- ASSUMPTION: usage draws from the allowance first, so the expired amount is min(balance, allowance).
  If purchased credits must never be touched even when the allowance was spent, a bucket model is needed.
- No scheduler yet. A missed run is caught up by running the periods in order; each period is idempotent.
- Zero balance writes no row, so a later run for the same period could still expire credits added in
  between (for example a purchase). Run expiry only after the period has ended.
- ADR-005 text still says kinds are the seven listed; it needs a small follow-up note in its own PR
  (ADR edits are not silent).
