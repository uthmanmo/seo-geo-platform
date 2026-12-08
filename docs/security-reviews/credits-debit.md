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

- Unused credits are not expired at month end. ADR-005 forbids negative adjustments and the ledger is
  append-only, so no-rollover needs a new ledger kind (migration plus ADR). Owner decision needed.
  Only the monthly grant is built (grantMonthlyCredits, idempotent per period, allowances from
  CREDITS_MONTHLY_<PLAN> config). It is not wired to payments or a scheduler.
- The reserve uses the worker's page cap, not a per-plan cap: there is no billing or plan model yet.
- If the worker dies mid-run, the reservation stays held until it expires (existing expireStale).

## Display (Dec 8)

- The audit results page reads the run's commit entry (`runCreditsCharged`, select only, scoped by workspace and RLS) and shows it as "Credits used". No new write path. A run without a commit entry shows no line. Test: sv-audit-read integration (value, null, cross-workspace).
