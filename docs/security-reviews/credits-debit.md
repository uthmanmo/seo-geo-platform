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

## Month-end expiry, bucket model (Dec 8; owner rule 19:58: purchased credits are never zeroed)

New ledger kind `period_expiry` (migration 0027). The ledger stays append-only: expiry is one new
negative row, nothing is edited. `adjust` is still > 0 only (ADR-005); expiry is a separate kind. DB rules
(CHECK): amount < 0, no reservation, a non-blank reason.

Buckets are derived from the ledger, not stored: the allowance bucket of period P is the monthly grant
(key `monthly:P:grant`); purchased credits are everything else. Usage draws from the allowance first, so
`Ledger.expirePeriod(workspace, { period, actorUserId })` computes, under the per-workspace advisory lock:

    left    = max(0, grant(P) - spent)       spent = -(reserve + release + refund rows) from the P grant row
                                              up to the next period's grant row (or now)
    expired = min(left, balance)             one row of -expired, key monthly:P:expiry, plus audit row

Result: unused allowance expires; credits bought never do (they only go down when usage took them after the
allowance was used up); held reservations are untouched; no grant for P or nothing left writes no row.

| Threat                                            | Control                                                   | Test                                                 |
| ------------------------------------------------- | --------------------------------------------------------- | ---------------------------------------------------- |
| Purchased credits expired                         | expiry capped by the unused allowance, not by the balance | ledger integration: purchase stays whole (3 cases)   |
| Balance driven negative                           | min with the balance read under the lock                  | ledger integration: race with 6 parallel reserves    |
| Expiring credits held for a running audit         | held credits are already out of the balance               | ledger integration: open reservation stays usable    |
| Failed/released work counted as usage             | release rows reduce `spent`                               | ledger integration: released reservation             |
| Next period's usage counted against this period   | window ends at the next grant row                         | ledger integration: Dec to Jan, two periods in a row |
| Double expiry on retry                            | fixed key per period, replay writes nothing               | ledger integration: replay, one row                  |
| Same key, different actor                         | fingerprint check raises idempotency_conflict             | ledger integration                                   |
| Positive, zero, reservation-bound, reasonless row | CHECK constraints                                         | schema integration: period_expiry shape              |
| Editing or deleting an expiry row                 | append-only trigger, no UPDATE/DELETE grant               | ledger integration: app_user and superuser refused   |
| Another workspace's data used                     | every query scoped to one workspace id, RLS on insert     | ledger integration: two workspaces                   |

Open items:

- Not wired to a scheduler or payments. Expiry for period P must run after P ends and before the grant for P+1
  (the window is bounded by the next grant, so a late run is still right, but a run before the period ends
  would expire credits still usable).
- The monthly grant must go through `grantMonthlyCredits` (key `monthly:P:grant`); a grant under another key
  is treated as purchased-like and never expires.
- Credits returned by a release or refund after the expiry run (for example a reservation held across the
  month end) stay in the balance and carry into the next period. Small and in the owner's favor.
- Row timestamps are transaction start times; two operations racing at the exact boundary of a grant can
  land on either side of the window.
- ADR-005 kinds: see the amendment at the end of ADR-005.
