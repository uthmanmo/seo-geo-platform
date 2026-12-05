set local role app_owner;
-- 0017: Z1.4 notices raised by the notify-only trigger evaluator (ADR-009 decision 3, addendum 0.4).
-- A notice is a message for the owner. It cannot switch a provider or spend: this table has no link
-- to bindings, caps or modes, and the evaluator code writes nothing else. Only the job (no user)
-- inserts notices. An owner or admin may mark one read. No DELETE grant, no other UPDATE column.
-- One notice per workspace, trigger, category and day, so a long breach does not flood the owner.

create table sv_trg_notices (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  trigger_key text not null check (trigger_key in ('TRG-CLIENTS', 'TRG-MRR', 'TRG-USAGE', 'TRG-QUALITY', 'TRG-RISK')),
  category text check (category in (
    'crawl', 'performance', 'owned_data', 'keyword_metrics', 'question_source', 'serp', 'backlink',
    'schema_validation', 'llm', 'answer_engine', 'arabic_nlp', 'report_renderer', 'notification', 'infra')),
  observed numeric(18, 4) not null check (observed >= 0),
  threshold numeric(18, 4) not null check (threshold >= 0),
  unit text not null check (length(unit) between 1 and 40),
  -- Copied from the policy at the time, so the notice says whose number it was.
  provisional boolean not null,
  set_by text not null check (set_by in ('assistant_proposal', 'owner')),
  notice_date date not null,
  created_at timestamptz not null default now(),
  acknowledged_at timestamptz,
  check (set_by = 'owner' or provisional)
);
create unique index sv_trg_notices_day_idx
  on sv_trg_notices (workspace_id, trigger_key, coalesce(category, ''), notice_date);
create index sv_trg_notices_ws_idx on sv_trg_notices (workspace_id, created_at);

alter table sv_trg_notices enable row level security;
alter table sv_trg_notices force row level security;

create policy sv_trg_notices_select on sv_trg_notices for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_trg_notices_insert on sv_trg_notices for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and nullif(current_setting('app.user_id', true), '') is null
  );
create policy sv_trg_notices_update on sv_trg_notices for update to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and current_member_role() in ('owner', 'admin')
  )
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

revoke all on sv_trg_notices from public;
revoke all on sv_trg_notices from app_user;
grant select, insert on sv_trg_notices to app_user;
grant update (acknowledged_at) on sv_trg_notices to app_user;
