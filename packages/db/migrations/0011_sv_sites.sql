set local role app_owner;
-- 0011: Z0.1 search-visibility sites and ownership checks (docs/specs/search-visibility-execution-plan.md).
-- New tables only, `sv_` prefix, no change to any P0 table. The first spec says "organization or
-- project": in P0 the tenant is `workspaces`, so these tables carry workspace_id and there is no
-- project level yet (a site is the project-like unit).
-- Rules, same as 0002 and 0004:
--   * RLS enabled and forced, one policy per command, fail closed without app.workspace_id.
--   * Reading is for any member of the workspace. Writing from a user request needs owner or admin.
--     A background job runs with a workspace and no user, so a missing app.user_id is allowed to
--     write (the job is server code; an end user's request always sets app.user_id).
--   * No DELETE grant: a site is archived, never deleted (zero-delete rule).

create table sv_sites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  -- Bare host name, lowercase letters, digits, hyphens and dots, at least one dot, no scheme, port or path.
  domain citext not null
    check (length(domain) <= 253 and domain ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$'),
  display_name text not null check (length(display_name) between 1 and 120),
  status text not null default 'pending' check (status in ('pending', 'verified', 'archived')),
  verified_at timestamptz,
  archived_at timestamptz,
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'verified' or verified_at is not null),
  check ((status = 'archived') = (archived_at is not null)),
  unique (id, workspace_id)
);
-- One live row per domain in a workspace.
create unique index sv_sites_workspace_domain_idx on sv_sites (workspace_id, domain)
  where status <> 'archived';
-- A domain can be verified by one workspace at a time (the check is global, so it also works across tenants).
create unique index sv_sites_verified_domain_idx on sv_sites (domain) where status = 'verified';
create index sv_sites_workspace_idx on sv_sites (workspace_id, created_at);

create table sv_site_verifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  site_id uuid not null,
  method text not null check (method in ('dns_txt', 'html_file', 'meta_tag')),
  -- Random challenge the owner publishes on the domain (43 url-safe characters). It proves control
  -- of the domain and is public once published, so it is not a secret.
  token text not null check (token ~ '^[A-Za-z0-9_-]{43}$'),
  status text not null default 'pending' check (status in ('pending', 'verified', 'failed', 'expired')),
  expires_at timestamptz not null,
  checked_at timestamptz,
  verified_at timestamptz,
  failure_code text check (length(failure_code) <= 60),
  created_at timestamptz not null default now(),
  check (status <> 'verified' or verified_at is not null),
  -- the verification must belong to a site of the same workspace
  foreign key (site_id, workspace_id) references sv_sites (id, workspace_id)
);
create index sv_site_verifications_site_idx on sv_site_verifications (site_id, created_at);

-- Keep updated_at honest and make "archived" final: a new site is added instead of reviving one.
create function sv_sites_guard() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if old.status = 'archived' and new.status <> 'archived' then
      raise exception 'an archived site cannot be restored' using errcode = '23514';
    end if;
    new.updated_at := now();
    return new;
  end
  $$;
create trigger sv_sites_guard_trg before update on sv_sites
  for each row execute function sv_sites_guard();

alter table sv_sites enable row level security;
alter table sv_sites force row level security;
alter table sv_site_verifications enable row level security;
alter table sv_site_verifications force row level security;

create policy sv_sites_select on sv_sites for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_sites_insert on sv_sites for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  );
create policy sv_sites_update on sv_sites for update to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  )
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

create policy sv_site_verifications_select on sv_site_verifications for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy sv_site_verifications_insert on sv_site_verifications for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (nullif(current_setting('app.user_id', true), '') is null
         or current_member_role() in ('owner', 'admin'))
  );
create policy sv_site_verifications_update on sv_site_verifications for update to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

revoke all on sv_sites, sv_site_verifications from public;
revoke all on sv_sites, sv_site_verifications from app_user;
grant select, insert on sv_sites to app_user;
grant update (display_name, status, verified_at, archived_at) on sv_sites to app_user;
grant select, insert on sv_site_verifications to app_user;
grant update (status, checked_at, verified_at, failure_code) on sv_site_verifications to app_user;
