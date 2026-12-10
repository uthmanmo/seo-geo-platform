# Z-series status (search visibility build)

Written 2026-12-05 from docs/STATE.md and the merged PRs #76 to #114 (refreshed 2026-12-05 after Z3). This is a roll-up, not a new source of truth: STATE.md and the ADRs win if they differ.

## Built and merged (all tested, none running in production)

| Area                          | What exists                                                                                                                                                                                                                                  | PRs           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| Decisions                     | ADR-009 (owner decisions), ADR-010 (database and deploy)                                                                                                                                                                                     | #76, #86      |
| Data model                    | Sites and ownership challenges, providers, plan limits, bindings, usage log, source licences, provenance labels, score configs, provider policies                                                                                            | #77 to #83    |
| Switch triggers               | Proposed TRG values (provisional), notify-only evaluator and notices table                                                                                                                                                                   | #84, #93      |
| CI checks                     | Docker end-to-end, pooler mode, SMTP TLS                                                                                                                                                                                                     | #85, #90, #88 |
| Cost control                  | Quota gate and usage recorder (free mode has zero caps)                                                                                                                                                                                      | #89           |
| Ownership                     | Site ownership check logic (DNS, file, meta tag) with injected lookups                                                                                                                                                                       | #91           |
| Guard rails                   | Lint rule: provider SDKs only inside packages/providers                                                                                                                                                                                      | #92           |
| Client data                   | CSV import parser and validator (no OAuth)                                                                                                                                                                                                   | #94           |
| Sites and audit screens       | Sites service (tenant-scoped), sites list with add-site and ownership check, read-only audit results page with five states, job wired into pg-boss behind the flag                                                                           | #104 to #107  |
| GEO, AEO, voice, trust checks | JSON-LD checks (C2), AI crawler access and no-JS content (B5), question headings and answer facts (C1), E-E-A-T supporting signals (C8), voice readiness (C7), area labels on the results page. Facts and labels only: no score, no LLM call | #108 to #114  |
| Review                        | Forward obstacle review (docs/reviews/forward-obstacles.md)                                                                                                                                                                                  | #111          |
| Audit                         | CWV budgets, robots.txt and URL frontier, HTML checks, run and finding tables, runner, job entry point, report model, finding texts                                                                                                          | #95 to #102   |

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
4. Email account and sender (ADR-010 list), backup storage location and key holder, domain and TLS. DECIDED (ADR-011): backups daily, encrypted, off-host, 14 days, monthly restore test; retention 90 days for audit and crawl data.
5. How verified-site expiry works: never, re-check every N days, or re-check on a signal.
6. Notice delivery channel for trigger notices (email, in-app, both).
7. Confirm the provisional severity labels for audit findings (docs/STATE.md Z2.6).
8. Arabic review by a native speaker: finding texts, CSV headers, all seed copy (ARABIC_NEEDS_NATIVE_REVIEW stays true).
9. Legal review of the terms and privacy text, and Google OAuth approvals (not started, needs accounts).
10. Retention and erasure for sv_ data before real customer data (docs/reviews/forward-obstacles.md). DECIDED (ADR-011): 90 days for audit and crawl data, account data until deletion request, delete-my-data option. Not built: needs a host, and a reviewed change to the archive-only rule.
11. Can an agency verify and manage a client's domain (today one verified owner per domain).
12. Which locales go live first (ten catalogs exist, ar and en are enabled).
13. Crawl go-live: keep it a code change, or make it an env switch.
14. Confirm the answer-length range and the D1 score design before any score is shown.
15. A real-browser check of the app (he said not now).

## Engineering gaps recorded (no owner needed)

- Crawl is serial, with no politeness delay, robots cache, crawl-delay or sitemap support. A delay value needs a verified source or an owner choice.
- No CWV measurement: needs a browser or lab host.
- Jobs has no dependency on core yet; wiring the job into pg-boss is a separate PR.
- Login throttle is in memory; failed login, sign-up and reset write no audit rows; pg-boss errors are swallowed; esbuild moderate advisory (dev only); `style-src unsafe-inline`.
- Several screens still show fixtures (trial banner data). The sites page and audit results page read real data.
- Z3 checks are first slices. Rule and word tables (JSON-LD required properties, AI crawler tokens, question words, link words, local business types) are assistant proposals and TO VERIFY against schema.org, Google and provider documentation. No answer-length range, no score (D1) and no per-bot display yet.
- No way to create a queued audit run (needs the start endpoint, the crawl switch and the owner items above).

## Safety rules held throughout

Zero deletions (no tracked file, migration, data or branch removed). New tables are archive-only, with no DELETE grant. No secrets in code or logs. Every merge was pinned to the tested SHA with CI green. Security work has negative tests and a review file in docs/security-reviews/.

## Update 2026-12-10 08:08: all values decided

The owner approved every value in the list above with "موافق" (08:08). Final values, including the builder picks, are in `docs/product/owner-decisions-2026-12-10-z-series.md`. Still PENDING: items 4 (email account, sender, domain) and 10 (Saudi lawyer review, Google OAuth approval). The "Owner decisions waiting" list above is kept as history.
