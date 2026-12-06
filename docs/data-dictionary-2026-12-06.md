# Data dictionary, update of 2026-12-06 (migrations 0000 to 0020)

This is a new dated file. `docs/data-dictionary.md` (0000 to 0009 plus the Z0 tables) stays as it was and is still correct for the tables it lists. This file adds what it does not list and records the audit actions. Source of truth is the SQL in `packages/db/migrations`; `packages/db/src/schema.ts` mirrors it. Rule from now on: a pull request that adds a migration also adds its tables here (or in the next dated file).

## Tables missing from the older file

| Table             | Migration | Purpose                                                                                                       | Key columns                                                                                                                                                                                                  | Access for app_user                                                                                                                                       | RLS                   |
| ----------------- | --------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| sv_trg_notices    | 0017      | Messages to the owner raised by the notify-only trigger evaluator. A notice cannot switch a provider or spend | id, workspace_id, trigger_key (TRG-CLIENTS, TRG-MRR, TRG-USAGE, TRG-QUALITY, TRG-RISK), category, observed, threshold, unit, provisional, set_by (assistant_proposal or owner), notice_date, acknowledged_at | Members read; only a job (no user) inserts; owner or admin may set acknowledged_at only; no delete. One notice per workspace, trigger, category and day   | Yes                   |
| sv_audit_runs     | 0018      | One audit run of a verified site                                                                              | id, workspace_id, site_id (verified sites only), status (queued, running, completed, failed, canceled), requested_by, pages_found, failure_code, created_at, started_at, finished_at                         | Select and insert for owner or admin or a job; only a job moves status, pages_found, failure_code and the two times; status only moves forward; no delete | Yes                   |
| sv_audit_findings | 0018      | Findings of a run: codes and short facts, no page copies                                                      | id, workspace_id, run_id, url (http or https, up to 2048), source (html, cwv, robots), code (a to z, 0 to 9, underscore), detail (up to 200), created_at                                                     | Select; insert only by a job and only while the run is queued or running; no update, no delete                                                            | Yes                   |
| staff_members     | 0019      | Users allowed into the staff area (`/admin/*`)                                                                | user_id (primary key, references users), granted_at, note (1 to 200 chars)                                                                                                                                   | None. Read only through `auth_is_staff(uuid)`, true only for a listed, enabled user with a verified email. Changes are made by hand as the owner role     | Yes (owner role only) |

## Audit actions in audit_log (all written in the same statement as the change)

User level, null workspace, not readable by `app_user` (migrations 0010 and 0020): `auth.login`, `auth.logout`, `auth.logout_all`, `auth.password_set`, `auth.password_remove`, `auth.signup`, `auth.verify_requested`, `auth.email_verified` (first time only), `auth.reset_requested`, `auth.oauth_link` (meta: provider only), `auth.login_failed` (existing account only, at most one per user per 60 seconds, keyed ip hash), `profile.update`, `session.revoke` (0009), and for staff changes `staff.grant`, `staff.update`, `staff.revoke`, `staff.truncate` (trigger on staff_members, meta: db_login, the note is not copied).

Workspace level: workspace create, role change, member remove and invite events (0009).

No row holds a password, a hash, a token or a token hash.

## Functions added since the older file

`auth_record_login_failure(uuid, text)` (0020, SECURITY DEFINER, EXECUTE for app_user only). `staff_members_audit()` is a trigger function, not SECURITY DEFINER, no EXECUTE for app_user. Policy `owner_select` on audit_log lets the owner role read rows (needed by the failed-login limiter).

## Personal data (additions)

`auth.login_failed` stores a keyed hash of the IP, never the IP. `staff_members.note` is free text written by the owner; keep it free of personal data. Retention follows ADR-011 (90 days for audit and crawl data); no cleanup job exists yet.

## Not in the database yet

Run creation and the audit queue producer (code), billing tables, report tables, client search data tables (GSC, GA4, Bing).
