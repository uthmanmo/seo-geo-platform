# Z-series status (search visibility build)

Written 2026-12-05 from docs/STATE.md and the merged PRs #76 to #102. This is a roll-up, not a new source of truth: STATE.md and the ADRs win if they differ.

## Built and merged (all tested, none running in production)

| Area            | What exists                                                                                                                                       | PRs           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Decisions       | ADR-009 (owner decisions), ADR-010 (database and deploy)                                                                                          | #76, #86      |
| Data model      | Sites and ownership challenges, providers, plan limits, bindings, usage log, source licences, provenance labels, score configs, provider policies | #77 to #83    |
| Switch triggers | Proposed TRG values (provisional), notify-only evaluator and notices table                                                                        | #84, #93      |
| CI checks       | Docker end-to-end, pooler mode, SMTP TLS                                                                                                          | #85, #90, #88 |
| Cost control    | Quota gate and usage recorder (free mode has zero caps)                                                                                           | #89           |
| Ownership       | Site ownership check logic (DNS, file, meta tag) with injected lookups                                                                            | #91           |
| Guard rails     | Lint rule: provider SDKs only inside packages/providers                                                                                           | #92           |
| Client data     | CSV import parser and validator (no OAuth)                                                                                                        | #94           |
| Audit           | CWV budgets, robots.txt and URL frontier, HTML checks, run and finding tables, runner, job entry point, report model, finding texts               | #95 to #102   |

## What is OFF

- The audit job: `AUDIT_CRAWL_ENABLED = false`. Nothing creates queued runs and nothing schedules the job. No real site has been contacted.
- The trigger evaluator: nothing calls it, thresholds are unset, no delivery channel for notices.
- Site ownership check: nothing calls it, no live DNS or HTTP lookup.
- CSV import: no upload endpoint, no storage.
- Provider usage: the gate and recorder have no caller. Free mode has zero caps and triggers only notify.

## Owner decisions waiting (Othman)

1. Hosting and where the crawler runs (a host is needed for any real crawl).
2. The crawler name (robots.txt product token and user agent). Tests use a placeholder; nothing ships a default.
3. When to switch the audit on, and per-plan run and page limits.
4. Email account and sender (ADR-010 list), backup schedule and storage, retention period, domain and TLS.
5. How verified-site expiry works: never, re-check every N days, or re-check on a signal.
6. Notice delivery channel for trigger notices (email, in-app, both).
7. Confirm the provisional severity labels for audit findings (docs/STATE.md Z2.6).
8. Arabic review by a native speaker: finding texts, CSV headers, all seed copy (ARABIC_NEEDS_NATIVE_REVIEW stays true).
9. Legal review of the terms and privacy text, and Google OAuth approvals (not started, needs accounts).
10. A real-browser check of the app (he said not now).

## Engineering gaps recorded (no owner needed)

- Crawl is serial, with no politeness delay, robots cache, crawl-delay or sitemap support. A delay value needs a verified source or an owner choice.
- No CWV measurement: needs a browser or lab host.
- Jobs has no dependency on core yet; wiring the job into pg-boss is a separate PR.
- Login throttle is in memory; failed login, sign-up and reset write no audit rows; pg-boss errors are swallowed; esbuild moderate advisory (dev only); `style-src unsafe-inline`.
- Several screens still show fixtures (sites page, trial banner data).

## Safety rules held throughout

Zero deletions (no tracked file, migration, data or branch removed). New tables are archive-only, with no DELETE grant. No secrets in code or logs. Every merge was pinned to the tested SHA with CI green. Security work has negative tests and a review file in docs/security-reviews/.
