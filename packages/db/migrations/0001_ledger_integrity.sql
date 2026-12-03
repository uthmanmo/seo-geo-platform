-- 0001: ledger integrity (ADR-005): per-kind CHECK, indexes, credit_balance(), append-only triggers.
set local role app_owner;

-- Per-kind sign rules. Approved: no negative adjustments, so adjust is > 0.
-- Amount upper bounds are not in SQL. They are config values checked in the ledger service.
alter table credit_ledger add constraint credit_ledger_kind_amount check (
  (kind = 'grant' and amount > 0)
  or (kind = 'purchase' and amount > 0)
  or (kind = 'reserve' and amount < 0)
  or (kind = 'commit' and amount = 0)
  or (kind = 'release' and amount > 0)
  or (kind = 'refund' and amount > 0)
  or (kind = 'adjust' and amount > 0)
);

alter table credit_ledger add constraint credit_ledger_reservation_required check (
  kind not in ('reserve', 'commit', 'release') or reservation_id is not null
);

alter table credit_ledger add constraint credit_ledger_adjust_reason check (
  kind <> 'adjust' or (reason is not null and char_length(btrim(reason)) > 0)
);

create index credit_ledger_workspace_created_idx on credit_ledger (workspace_id, created_at, id);
create index credit_ledger_workspace_reservation_idx on credit_ledger (workspace_id, reservation_id);
create index credit_reservations_status_expires_idx on credit_reservations (status, expires_at);
create index credit_reservations_workspace_idx on credit_reservations (workspace_id);
create index memberships_user_idx on memberships (user_id);
create index sessions_user_idx on sessions (user_id);
create index audit_log_workspace_created_idx on audit_log (workspace_id, created_at);

-- The one place a balance is computed. SECURITY INVOKER, so RLS applies to the caller.
create function credit_balance(p_workspace_id uuid) returns bigint
  language sql stable security invoker
  set search_path = public, pg_catalog
  as $$
    select coalesce(sum(amount), 0)::bigint from credit_ledger where workspace_id = p_workspace_id
  $$;

create function credit_ledger_append_only() returns trigger
  language plpgsql security invoker
  set search_path = public, pg_catalog
  as $$
  begin
    raise exception 'credit_ledger is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;

create trigger credit_ledger_no_update_delete
  before update or delete on credit_ledger
  for each row execute function credit_ledger_append_only();

create trigger credit_ledger_no_truncate
  before truncate on credit_ledger
  for each statement execute function credit_ledger_append_only();
