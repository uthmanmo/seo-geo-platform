# Security review: Z2.3 audit runs and findings

Scope: migration 0018 (`sv_audit_runs`, `sv_audit_findings`).

| Threat                                                           | Control                                                                                                               | Negative test                                             |
| ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Auditing or crawling a site the workspace has not proved it owns | Insert trigger requires `sv_sites.status = 'verified'` in the same workspace                                          | pending site 23514; other workspace's site refused        |
| A member starts runs                                             | Insert policy: owner, admin or the job                                                                                | member insert 42501                                       |
| A user forges results or moves a run                             | Update and findings insert policies need no `app.user_id` (job only)                                                  | owner update changes 0 rows; owner finding insert 42501   |
| Run state tampering                                              | Guard trigger: starts queued, forward only, finished is final, queued cannot complete; checks tie state to timestamps | jump, restart and edit-after-finish all 23514             |
| Identity rewritten                                               | Column grants limit UPDATE to status, pages_found, failure_code, started_at, finished_at                              | site_id, workspace_id, requested_by, created_at all 42501 |
| Findings added to a closed run or another tenant's run           | Findings guard trigger + composite FK (run_id, workspace_id)                                                          | finished run 23514; other workspace refused               |
| Stored page content or script in findings                        | url must be http(s) and at most 2048 chars; code `[a-z0-9_]` only; detail at most 200 chars; source from a fixed list | javascript: url, long url, bad source, bad code all 23514 |
| Cross-tenant read, edit, delete                                  | RLS select by workspace; no UPDATE on findings, no DELETE grant                                                       | other owner sees 0 rows; update/delete 42501              |

Residual: nothing creates runs or writes findings yet (no crawler, no job). Verification can expire later (open item from Z1.2), but a run already created stays valid for its own record. `detail` is free text up to 200 chars written by server code: the UI must escape it.
