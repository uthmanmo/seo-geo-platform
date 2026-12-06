set local role app_owner;
-- 0021: P1-01A run creation guards (docs/build/work-orders/p1-v2.md, WO-P1-01A).
-- Adds one nullable column and two partial unique indexes to sv_audit_runs. No existing column, policy,
-- grant or trigger changes. The table-level INSERT grant of 0018 already covers the new column; the
-- column-level UPDATE grant does not, so nobody can change the key after the insert.
--   * idempotency_key: the same key for the same site of the same workspace gives the same run.
--     Letters, digits, dash and underscore only, 8 to 100 characters (caller makes it, e.g. a uuid).
--   * One active run per site: at most one row with status queued or running.
-- The idempotency index is created FIRST on purpose: when two identical requests race, the arbiter
-- on this index decides, so the second one sees a replay and not an "active run" error.

alter table sv_audit_runs
  add column idempotency_key text
  check (idempotency_key is null or idempotency_key ~ '^[A-Za-z0-9_-]{8,100}$');

create unique index sv_audit_runs_idem_idx
  on sv_audit_runs (workspace_id, site_id, idempotency_key)
  where idempotency_key is not null;

create unique index sv_audit_runs_one_active_idx
  on sv_audit_runs (site_id)
  where status in ('queued', 'running');
