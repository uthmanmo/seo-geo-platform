set local role app_owner;
-- 0012: Z0.3 provider catalog, plan limits, per-workspace bindings and usage log
-- (docs/specs/search-visibility-execution-plan.md, addendum ب-5). New tables only, `sv_` prefix.
-- Two global catalog tables (no workspace_id): sv_data_providers and sv_plan_limits. They are
-- read-only for app_user and are filled by the owner role (migrations and staff tooling later).
-- No value is invented here: no provider rows, no plan limits are seeded.
-- Two tenant tables: sv_provider_bindings (which providers serve a category, with a spending cap)
-- and sv_provider_usage (append-only usage log). Quota windows are computed from the usage log
-- by queries in code (the P0 rule is no views in the public schema).
-- Money rule: a binding in free mode has zero caps. Switching a binding to paid or hybrid, or raising
-- a cap, needs the workspace owner (a spend decision), never a job and never an admin alone.
-- No DELETE grant anywhere (zero-delete rule).

create table sv_data_providers (
  id text primary key check (id ~ '^[a-z][a-z0-9_]{1,63}$'),
  category text not null check (category in (
    'crawl', 'performance', 'owned_data', 'keyword_metrics', 'question_source', 'serp', 'backlink',
    'schema_validation', 'llm', 'answer_engine', 'arabic_nlp', 'report_renderer', 'notification', 'infra')),
  display_name text not null check (length(display_name) between 1 and 120),
  method text not null check (method in ('api', 'client_owned', 'assisted', 'estimate', 'self_hosted')),
  free_tier text not null check (free_tier in ('F0', 'F1', 'F2', 'F3', 'F4', 'paid')),
  default_precision text not null check (default_precision in ('exact', 'average', 'estimate', 'proxy')),
  -- Providers start disabled. A provider with a legal flag (R1/R2 risk) can never be enabled here.
  enabled boolean not null default false,
  legal_flag text check (length(legal_flag) <= 64),
  -- Last declared or tested capabilities (the UI reads them). A value can be the string "TO_VERIFY".
  capabilities jsonb not null default '{}'::jsonb check (jsonb_typeof(capabilities) = 'object'),
  capabilities_checked_at timestamptz,
  created_at timestamptz not null default now(),
  check (legal_flag is null or not enabled)
);

create table sv_plan_limits (
  plan_key text not null check (plan_key ~ '^[a-z][a-z0-9_]{1,63}$'),
  limit_key text not null check (limit_key ~ '^[a-z][a-z0-9_.]{1,63}$'),
  value bigint not null check (value >= 0),
  -- A limit is a config value, labelled provisional until the owner confirms it.
  provisional boolean not null default true,
  note text check (length(note) <= 280),
  updated_at timestamptz not null default now(),
  primary key (plan_key, limit_key)
);

create table sv_provider_bindings (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  category text not null check (category in (
    'crawl', 'performance', 'owned_data', 'keyword_metrics', 'question_source', 'serp', 'backlink',
    'schema_validation', 'llm', 'answer_engine', 'arabic_nlp', 'report_renderer', 'notification', 'infra')),
  mode text not null default 'free' check (mode in ('free', 'paid', 'hybrid')),
  chain jsonb not null default '[]'::jsonb
    check (jsonb_typeof(chain) = 'array' and jsonb_array_length(chain) <= 20),
  monthly_usd_cap numeric(12, 2) not null default 0 check (monthly_usd_cap >= 0),
  per_run_usd_cap numeric(12, 4) not null default 0 check (per_run_usd_cap >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (mode <> 'free' or (monthly_usd_cap = 0 and per_run_usd_cap = 0)),
  unique (workspace_id, category)
);

create table sv_provider_usage (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  site_id uuid,
  provider_id text not null references sv_data_providers (id),
  units numeric(18, 4) not null check (units >= 0),
  unit text not null check (length(unit) between 1 and 40),
  est_cost_usd numeric(12, 6) check (est_cost_usd >= 0),
  occurred_at timestamptz not null default now(),
  foreign key (site_id, workspace_id) references sv_sites (id, workspace_id)
);
create index sv_provider_usage_window_idx on sv_provider_usage (workspace_id, provider_id, occurred_at);

create function sv_provider_bindings_touch() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    new.updated_at := now();
    return new;
  end
  $$;
create trigger sv_provider_bindings_touch_trg before update on sv_provider_bindings
  for each row execute function sv_provider_bindings_touch();

alter table sv_provider_bindings enable row level security;
alter table sv_provider_bindings force row level security;
alter table sv_provider_usage enable row level security;
alter table sv_provider_usage force row level security;

create policy sv_provider_bindings_select on sv_provider_bindings for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
-- A job (no user) may only write a free binding with zero caps (the check constraint enforces the caps).
-- A user request needs owner or admin for a free binding, and the owner for paid or hybrid.
create policy sv_provider_bindings_insert on sv_provider_bindings for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (
      (nullif(current_setting('app.user_id', true), '') is null and mode = 'free')
      or (nullif(current_setting('app.user_id', true), '') is not null
          and ((mode = 'free' and current_member_role() in ('owner', 'admin')) or current_member_role() = 'owner'))
    )
  );
create policy sv_provider_bindings_update on sv_provider_bindings for update to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  )
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (
      (nullif(current_setting('app.user_id', true), '') is null and mode = 'free')
      or (nullif(current_setting('app.user_id', true), '') is not null
          and ((mode = 'free' and current_member_role() in ('owner', 'admin')) or current_member_role() = 'owner'))
    )
  );

create policy sv_provider_usage_select on sv_provider_usage for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_provider_usage_insert on sv_provider_usage for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  );

revoke all on sv_data_providers, sv_plan_limits, sv_provider_bindings, sv_provider_usage from public;
revoke all on sv_data_providers, sv_plan_limits, sv_provider_bindings, sv_provider_usage from app_user;
grant select on sv_data_providers, sv_plan_limits to app_user;
grant select, insert on sv_provider_bindings to app_user;
grant update (mode, chain, monthly_usd_cap, per_run_usd_cap) on sv_provider_bindings to app_user;
-- Usage is append-only: no update, no delete.
grant select, insert on sv_provider_usage to app_user;
