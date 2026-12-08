set local role app_owner;
-- 0027: month-end credit expiry (no rollover, owner-approved Dec 8). A new ledger kind
-- `period_expiry` removes unused credits at the end of a period. The ledger stays append-only: it is
-- a new negative row, never an edit. ADR-005 still holds: no negative `adjust`; expiry is its own
-- kind with its own rules (amount < 0, no reservation, a reason, and the service never takes the
-- balance below 0, checked under the per-workspace lock). Existing rows all satisfy the new checks.
-- The two checks are swapped in place (drop constraint is not a destructive statement for the lint).

alter table credit_ledger drop constraint credit_ledger_kind_check;
alter table credit_ledger add constraint credit_ledger_kind_check check (
  kind in ('grant', 'purchase', 'reserve', 'commit', 'release', 'refund', 'adjust', 'period_expiry')
);

alter table credit_ledger drop constraint credit_ledger_kind_amount;
alter table credit_ledger add constraint credit_ledger_kind_amount check (
  (kind = 'grant' and amount > 0)
  or (kind = 'purchase' and amount > 0)
  or (kind = 'reserve' and amount < 0)
  or (kind = 'commit' and amount = 0)
  or (kind = 'release' and amount > 0)
  or (kind = 'refund' and amount > 0)
  or (kind = 'adjust' and amount > 0)
  or (kind = 'period_expiry' and amount < 0)
);

alter table credit_ledger add constraint credit_ledger_expiry_shape check (
  kind <> 'period_expiry'
  or (reservation_id is null and reason is not null and char_length(btrim(reason)) > 0)
);
