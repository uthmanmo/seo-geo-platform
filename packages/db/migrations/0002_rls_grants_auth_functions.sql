-- 0002: row-level security, least-privilege grants, SECURITY DEFINER auth functions (ADR-004).
set local role app_owner;

-- ---------------------------------------------------------------------------------------
-- Tenant tables: ENABLE and FORCE RLS. Policies are written per command and fail closed:
-- with no app.workspace_id the comparison is NULL, so no rows and no error.
-- ---------------------------------------------------------------------------------------
alter table workspaces enable row level security;
alter table workspaces force row level security;
alter table memberships enable row level security;
alter table memberships force row level security;
alter table credit_ledger enable row level security;
alter table credit_ledger force row level security;
alter table credit_reservations enable row level security;
alter table credit_reservations force row level security;
alter table audit_log enable row level security;
alter table audit_log force row level security;

-- credit_ledger: append-only, so only SELECT and INSERT policies exist.
create policy ledger_select on credit_ledger for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy ledger_insert on credit_ledger for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

create policy reservations_select on credit_reservations for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy reservations_insert on credit_reservations for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy reservations_update on credit_reservations for update to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

-- audit_log: rows with a null workspace_id are not readable or writable by app_user.
create policy audit_select on audit_log for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy audit_insert on audit_log for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

-- memberships: visible for the active workspace or for the user's own rows (list my workspaces).
create policy memberships_select on memberships for select to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    or user_id = nullif(current_setting('app.user_id', true), '')::uuid
  );
create policy memberships_insert on memberships for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy memberships_update on memberships for update to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy memberships_delete on memberships for delete to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

-- workspaces: visible when active or when the user is a member; any authenticated user can
-- create one as themselves; no DELETE (soft delete later).
create policy workspaces_select on workspaces for select to app_user
  using (
    id = nullif(current_setting('app.workspace_id', true), '')::uuid
    or id in (
      select m.workspace_id from memberships m
      where m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
create policy workspaces_insert on workspaces for insert to app_user
  with check (created_by = nullif(current_setting('app.user_id', true), '')::uuid);
create policy workspaces_update on workspaces for update to app_user
  using (id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (id = nullif(current_setting('app.workspace_id', true), '')::uuid);

-- ---------------------------------------------------------------------------------------
-- Auth tables: app_user gets NO table privileges and NO policies. RLS is on and forced as a
-- second wall. app_owner gets an explicit policy because FORCE applies to owners too, and
-- the SECURITY DEFINER functions below run as app_owner.
-- ---------------------------------------------------------------------------------------
alter table users enable row level security;
alter table users force row level security;
alter table oauth_accounts enable row level security;
alter table oauth_accounts force row level security;
alter table sessions enable row level security;
alter table sessions force row level security;
alter table email_tokens enable row level security;
alter table email_tokens force row level security;

create policy owner_all on users to app_owner using (true) with check (true);
create policy owner_all on oauth_accounts to app_owner using (true) with check (true);
create policy owner_all on sessions to app_owner using (true) with check (true);
create policy owner_all on email_tokens to app_owner using (true) with check (true);

-- ---------------------------------------------------------------------------------------
-- Grants (least privilege). Nothing is granted to PUBLIC.
-- ---------------------------------------------------------------------------------------
revoke all on all tables in schema public from public;
revoke all on users, oauth_accounts, sessions, email_tokens from app_user;

grant select, insert, update on workspaces to app_user;
grant select, insert, update, delete on memberships to app_user;
grant select, insert on credit_ledger to app_user;
grant select, insert, update on credit_reservations to app_user;
grant select, insert on audit_log to app_user;
grant select on feature_flags to app_user;

revoke all on function credit_balance(uuid) from public;
grant execute on function credit_balance(uuid) to app_user;

-- ---------------------------------------------------------------------------------------
-- SECURITY DEFINER auth functions: the only way app_user reaches the auth tables.
-- Fixed search_path, schema-qualified, one narrow job each. The list is checked by a test.
-- ---------------------------------------------------------------------------------------
create function auth_find_user_by_email(p_email citext)
  returns table (
    id uuid, email citext, email_verified_at timestamptz, password_hash text,
    display_name text, locale text, is_disabled boolean
  )
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select u.id, u.email, u.email_verified_at, u.password_hash, u.display_name, u.locale, u.is_disabled
    from public.users u where u.email = p_email
  $$;

create function auth_create_user(p_email citext, p_password_hash text, p_display_name text, p_locale text)
  returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    insert into public.users (email, password_hash, display_name, locale)
    values (p_email, p_password_hash, p_display_name, p_locale)
    returning id
  $$;

create function auth_find_session(p_token_hash text)
  returns table (
    session_id uuid, user_id uuid, expires_at timestamptz, revoked_at timestamptz,
    last_seen_at timestamptz, is_disabled boolean, email_verified_at timestamptz, locale text
  )
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select s.id, s.user_id, s.expires_at, s.revoked_at, s.last_seen_at,
           u.is_disabled, u.email_verified_at, u.locale
    from public.sessions s join public.users u on u.id = s.user_id
    where s.token_hash = p_token_hash
  $$;

create function auth_create_session(
  p_user_id uuid, p_token_hash text, p_user_agent text, p_ip_hash text, p_expires_at timestamptz
) returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    insert into public.sessions (user_id, token_hash, user_agent, ip_hash, expires_at)
    values (p_user_id, p_token_hash, p_user_agent, p_ip_hash, p_expires_at)
    returning id
  $$;

create function auth_revoke_session(p_token_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.sessions set revoked_at = now()
      where token_hash = p_token_hash and revoked_at is null
      returning 1
    )
    select exists (select 1 from r)
  $$;

create function auth_revoke_all_sessions(p_user_id uuid)
  returns integer
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.sessions set revoked_at = now()
      where user_id = p_user_id and revoked_at is null
      returning 1
    )
    select count(*)::integer from r
  $$;

create function auth_create_email_token(
  p_user_id uuid, p_email citext, p_purpose text, p_token_hash text,
  p_workspace_id uuid, p_role text, p_expires_at timestamptz
) returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    insert into public.email_tokens (user_id, email, purpose, token_hash, workspace_id, role, expires_at)
    values (p_user_id, p_email, p_purpose, p_token_hash, p_workspace_id, p_role, p_expires_at)
    returning id
  $$;

create function auth_consume_email_token(p_token_hash text, p_purpose text)
  returns table (user_id uuid, email citext, workspace_id uuid, role text)
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    update public.email_tokens t set used_at = now()
    where t.token_hash = p_token_hash and t.purpose = p_purpose
      and t.used_at is null and t.expires_at > now()
    returning t.user_id, t.email, t.workspace_id, t.role
  $$;

-- Functions default to EXECUTE for PUBLIC. Remove that and allow only the app role.
revoke all on function
  auth_find_user_by_email(citext),
  auth_create_user(citext, text, text, text),
  auth_find_session(text),
  auth_create_session(uuid, text, text, text, timestamptz),
  auth_revoke_session(text),
  auth_revoke_all_sessions(uuid),
  auth_create_email_token(uuid, citext, text, text, uuid, text, timestamptz),
  auth_consume_email_token(text, text)
  from public;
grant execute on function
  auth_find_user_by_email(citext),
  auth_create_user(citext, text, text, text),
  auth_find_session(text),
  auth_create_session(uuid, text, text, text, timestamptz),
  auth_revoke_session(text),
  auth_revoke_all_sessions(uuid),
  auth_create_email_token(uuid, citext, text, text, uuid, text, timestamptz),
  auth_consume_email_token(text, text)
  to app_user;
