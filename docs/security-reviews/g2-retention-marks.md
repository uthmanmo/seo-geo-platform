# G2: audit-run retention marks (archive only)

## Scope

Marks finished audit runs older than a configured age as eligible for retention. Nothing is deleted or changed. Approved by the owner as archive/mark only (C16). ADR-011 rule 1 applies.

## What was built

- Migration 0025: table `sv_audit_retention_marks` (run_id, workspace_id, marked_at), RLS enabled and forced, `app_user` has no access. Owner read policy on `sv_audit_runs` for marks.
- Function `sv_audit_retention_mark(age_days, limit)`: SECURITY DEFINER, fixed search_path, job context only (refuses when `app.user_id` is set), age below 1 raises 22023, returns a count.
- Queue `search.audit-retention-mark` and `registerWorkers` option `retention`. Dormant without config.

## Decisions

- Age and cron are config with no code default (the ADR says 90; it is not hard-coded).
- Real removal is NOT built. There is no DELETE grant. It needs its own reviewed change and owner approval.
- No per-run audit_log row is written.
- Reads do not hide marked runs.
- The worker is not wired into a running process.

## Negative tests

User context refused, age below 1 refused, non-integer age or limit refused, unfinished runs not marked, repeat run does not double mark, no row removed.

## Not run / TO VERIFY

Behaviour on production PG, scheduling in a real deployment, log shipping (needs a host, owner item).
