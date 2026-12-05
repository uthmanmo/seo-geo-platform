set local role app_owner;
-- 0013: Z0.4 provenance labels and the source license register (addendum ب-5, ADR-009 decisions 2 and 6).
-- sv_source_licenses is global and read-only for app_user. Nothing is seeded. Risk defaults to the
-- highest level (R3) and commercial use to 'unknown' until a reviewer sets them.
-- sv_data_provenance is per workspace and append-only: every stored third-party measurement gets one
-- row saying where it came from, how, when, and how precise it is (the UI shows these labels).
-- retention_until is a column only: there is no deletion job (ADR-009 decision 2). The owner sets the
-- retention period before any third-party data is stored.
-- No DELETE grant anywhere.

create table sv_source_licenses (
  id uuid primary key default gen_random_uuid(),
  source_key text not null unique check (source_key ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  display_name text not null check (length(display_name) between 1 and 120),
  license_name text check (length(license_name) <= 120),
  commercial_use text not null default 'unknown' check (commercial_use in ('allowed', 'restricted', 'forbidden', 'unknown')),
  attribution_required boolean not null default true,
  terms_url text check (terms_url is null or terms_url ~ '^https://'),
  risk text not null default 'R3' check (risk in ('R0', 'R1', 'R2', 'R3')),
  last_verified_at date,
  reviewer text check (length(reviewer) <= 120),
  created_at timestamptz not null default now(),
  -- A source marked allowed or R0 must have been read and dated by a reviewer.
  check ((commercial_use <> 'allowed' and risk not in ('R0')) or (last_verified_at is not null and reviewer is not null))
);

create table sv_data_provenance (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  site_id uuid,
  provider_id text not null references sv_data_providers (id),
  source_license_id uuid references sv_source_licenses (id),
  -- What the label belongs to: a table name and a row id in it (no foreign key, the target varies).
  subject_table text not null check (subject_table ~ '^[a-z][a-z0-9_]{1,63}$'),
  subject_id uuid not null,
  method text not null check (method in ('api', 'client_owned', 'assisted', 'estimate', 'self_hosted')),
  free_tier text not null check (free_tier in ('F0', 'F1', 'F2', 'F3', 'F4', 'paid')),
  precision text not null check (precision in ('exact', 'average', 'estimate', 'proxy')),
  fetched_at timestamptz not null,
  data_as_of timestamptz,
  notes text[] not null default '{}' check (cardinality(notes) <= 10),
  retention_until timestamptz,
  created_at timestamptz not null default now(),
  foreign key (site_id, workspace_id) references sv_sites (id, workspace_id)
);
create index sv_data_provenance_subject_idx on sv_data_provenance (workspace_id, subject_table, subject_id);

alter table sv_data_provenance enable row level security;
alter table sv_data_provenance force row level security;

create policy sv_data_provenance_select on sv_data_provenance for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_data_provenance_insert on sv_data_provenance for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  );

revoke all on sv_source_licenses, sv_data_provenance from public;
revoke all on sv_source_licenses, sv_data_provenance from app_user;
grant select on sv_source_licenses to app_user;
grant select, insert on sv_data_provenance to app_user;
