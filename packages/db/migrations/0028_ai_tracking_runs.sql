set local role app_owner;
-- 0028: ADR-016 slice 4. Quota log for scheduled AI tracking (owner decision 2026-12-09 12:10: plan quota,
-- no credit debit). Append-only, like credit_ledger: a `count` row claims one sample of one slot (a prompt on
-- an engine) for one ISO week; a `void` row undoes a count row (failed run), pointing to it. Counters are
-- derived (count rows with no void row), never stored, so a period reset is just the period changing.
-- The service enforces the plan limits under a per-workspace advisory lock; the constraints below keep the
-- shape honest. prompt_id has no foreign key yet: the prompts table does not exist.

create table ai_tracking_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  kind text not null check (kind in ('count', 'void')),
  period text not null check (period ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  week text not null check (week ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  prompt_id uuid not null,
  engine text not null check (char_length(engine) between 1 and 60),
  idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9:_.-]{1,190}$'),
  void_of uuid references ai_tracking_runs (id),
  reason text,
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key),
  unique (void_of),
  check ((kind = 'void') = (void_of is not null)),
  check (kind <> 'void' or (reason is not null and char_length(btrim(reason)) > 0))
);
create index ai_tracking_runs_period_idx on ai_tracking_runs (workspace_id, period, kind);
create index ai_tracking_runs_slot_idx on ai_tracking_runs (workspace_id, prompt_id, engine, week);

create function ai_tracking_runs_append_only() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'ai_tracking_runs is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;
create trigger ai_tracking_runs_no_update before update or delete on ai_tracking_runs
  for each row execute function ai_tracking_runs_append_only();

alter table ai_tracking_runs enable row level security;
alter table ai_tracking_runs force row level security;
create policy ai_tracking_runs_select on ai_tracking_runs for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy ai_tracking_runs_insert on ai_tracking_runs for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

revoke all on ai_tracking_runs from public;
revoke all on ai_tracking_runs from app_user;
grant select, insert on ai_tracking_runs to app_user;

create trigger ai_tracking_runs_no_truncate before truncate on ai_tracking_runs
  for each statement execute function ai_tracking_runs_append_only();
