-- 0000: roles and the P0 schema (docs/p0-spec.md section 5, plus the ADR-005 additions).
-- Forward-only. Runs as a role that may create roles and extensions (CI: postgres superuser).
-- No passwords here. Roles are created NOLOGIN. Local and CI test passwords are set by
-- packages/db/src/test-roles.ts. Production credentials come from the vault later.

create extension if not exists citext;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_owner') then
    create role app_owner nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
end
$$;

grant usage, create on schema public to app_owner;
grant usage on schema public to app_user;

-- Everything below is created and owned by app_owner, never by the runtime role.
set local role app_owner;

-- identity
create table users (
  id uuid primary key default gen_random_uuid(),
  email citext not null unique,
  email_verified_at timestamptz,
  password_hash text,
  display_name text,
  locale text not null default 'ar' check (locale in ('ar', 'en')),
  is_disabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table oauth_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  provider text not null,
  provider_account_id text not null,
  unique (provider, provider_account_id)
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  ip_hash text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);

create table email_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users (id) on delete cascade,
  email citext not null,
  purpose text not null check (purpose in ('verify_email', 'reset_password', 'invite')),
  token_hash text not null unique,
  workspace_id uuid,
  role text,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

-- tenancy
create table workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table memberships (
  workspace_id uuid not null references workspaces (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

-- credits. Reservations come first because the ledger references them (ADR-005 section 8).
create table credit_reservations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  amount bigint not null check (amount > 0),
  status text not null check (status in ('held', 'committed', 'released', 'expired')),
  expires_at timestamptz not null,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create table credit_ledger (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  kind text not null check (kind in ('grant', 'purchase', 'reserve', 'commit', 'release', 'refund', 'adjust')),
  amount bigint not null,
  reservation_id uuid references credit_reservations (id),
  idempotency_key text not null check (char_length(idempotency_key) between 1 and 200),
  reason text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now(),
  unique (workspace_id, idempotency_key)
);

-- audit
create table audit_log (
  id bigint generated always as identity primary key,
  workspace_id uuid,
  actor_user_id uuid,
  action text not null,
  target_type text,
  target_id text,
  ip_hash text,
  meta jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- feature flags
create table feature_flags (
  key text primary key,
  enabled boolean not null default false,
  rollout_percent int not null default 0 check (rollout_percent between 0 and 100),
  workspace_allowlist uuid[] not null default '{}'
);
