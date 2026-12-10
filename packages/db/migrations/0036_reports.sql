set local role app_owner;
-- 0036: stored reports (overnight item 9), dormant. One row per generated report: the request (`kind`,
-- `lang`, `params`), the generated content in `result`, the credits charged and where the content came
-- from (`source`: fake data in tests and dry runs, a real generator later). A report is history once
-- stored: append-only, never updated or deleted. A failed generation stores no row and charges nothing
-- (the credits service releases the reservation). `id` is client-supplied and doubles as the idempotency
-- key, so a repeated request returns the same report. No generator is wired and nothing is scheduled.

create table reports (
  id uuid primary key,
  workspace_id uuid not null references workspaces (id),
  kind text not null check (char_length(kind) between 2 and 40),
  lang text not null check (lang in ('ar', 'en')),
  params jsonb not null default '{}'::jsonb check (jsonb_typeof(params) = 'object'),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  credits int not null check (credits >= 0),
  source text not null check (source in ('fake', 'provider')),
  created_by uuid references users (id),
  created_at timestamptz not null default now()
);
create index reports_ws_idx on reports (workspace_id, created_at desc);

create function reports_append_only() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'reports is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;
create trigger reports_no_update before update or delete on reports
  for each row execute function reports_append_only();
create trigger reports_no_truncate before truncate on reports
  for each statement execute function reports_append_only();

alter table reports enable row level security;
alter table reports force row level security;
create policy reports_select on reports for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy reports_insert on reports for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
revoke all on reports from public;
revoke all on reports from app_user;
grant select, insert on reports to app_user;
