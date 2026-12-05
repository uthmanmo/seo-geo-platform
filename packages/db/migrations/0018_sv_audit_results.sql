set local role app_owner;
-- 0018: Z2.3 audit runs and findings (docs/specs/search-visibility-execution-plan.md, Z2).
-- New tables only. Same rules as 0011: RLS enabled and forced, fail closed without app.workspace_id,
-- no DELETE grant (a run is archived by its status, never deleted).
--   * A run can only be created for a VERIFIED site (the crawler may only visit what the owner proved).
--   * Owner or admin (or the job) creates a run. Only the job (no user) moves its status and writes findings.
--   * Status only moves forward. Findings can only be added while the run is queued or running.
-- Findings hold codes and short facts from packages/core html-audit and cwv-budgets, not page copies.

create table sv_audit_runs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  site_id uuid not null,
  status text not null default 'queued' check (status in ('queued', 'running', 'completed', 'failed', 'canceled')),
  requested_by uuid references users (id),
  pages_found integer not null default 0 check (pages_found >= 0),
  failure_code text check (length(failure_code) <= 60),
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  check (status in ('queued', 'canceled') or started_at is not null),
  check (status not in ('completed', 'failed', 'canceled') or finished_at is not null),
  unique (id, workspace_id),
  foreign key (site_id, workspace_id) references sv_sites (id, workspace_id)
);
create index sv_audit_runs_site_idx on sv_audit_runs (site_id, created_at);

create table sv_audit_findings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  run_id uuid not null,
  url text not null check (length(url) <= 2048 and url ~ '^https?://'),
  source text not null check (source in ('html', 'cwv', 'robots')),
  code text not null check (code ~ '^[a-z0-9_]{1,60}$'),
  detail text check (length(detail) <= 200),
  created_at timestamptz not null default now(),
  foreign key (run_id, workspace_id) references sv_audit_runs (id, workspace_id)
);
create index sv_audit_findings_run_idx on sv_audit_findings (run_id, created_at);

create function sv_audit_runs_guard() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    site_status text;
  begin
    if tg_op = 'INSERT' then
      select status into site_status from sv_sites
        where id = new.site_id and workspace_id = new.workspace_id;
      if site_status is distinct from 'verified' then
        raise exception 'an audit needs a verified site' using errcode = '23514';
      end if;
      if new.status <> 'queued' then
        raise exception 'a run starts queued' using errcode = '23514';
      end if;
      return new;
    end if;
    if old.status in ('completed', 'failed', 'canceled') then
      raise exception 'a finished run cannot change' using errcode = '23514';
    end if;
    if old.status = 'queued' and new.status = 'completed' then
      raise exception 'a run must run before it completes' using errcode = '23514';
    end if;
    return new;
  end
  $$;
create trigger sv_audit_runs_guard_trg before insert or update on sv_audit_runs
  for each row execute function sv_audit_runs_guard();

create function sv_audit_findings_guard() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  declare
    run_status text;
  begin
    select status into run_status from sv_audit_runs
      where id = new.run_id and workspace_id = new.workspace_id;
    if run_status is null or run_status not in ('queued', 'running') then
      raise exception 'findings can only be added to an open run' using errcode = '23514';
    end if;
    return new;
  end
  $$;
create trigger sv_audit_findings_guard_trg before insert on sv_audit_findings
  for each row execute function sv_audit_findings_guard();

alter table sv_audit_runs enable row level security;
alter table sv_audit_runs force row level security;
alter table sv_audit_findings enable row level security;
alter table sv_audit_findings force row level security;

create policy sv_audit_runs_select on sv_audit_runs for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_audit_runs_insert on sv_audit_runs for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  );
create policy sv_audit_runs_update on sv_audit_runs for update to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and nullif(current_setting('app.user_id', true), '') is null
  )
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

create policy sv_audit_findings_select on sv_audit_findings for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_audit_findings_insert on sv_audit_findings for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and nullif(current_setting('app.user_id', true), '') is null
  );

revoke all on sv_audit_runs, sv_audit_findings from public;
revoke all on sv_audit_runs, sv_audit_findings from app_user;
grant select, insert on sv_audit_runs to app_user;
grant update (status, pages_found, failure_code, started_at, finished_at) on sv_audit_runs to app_user;
grant select, insert on sv_audit_findings to app_user;
