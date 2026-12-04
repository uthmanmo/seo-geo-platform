set local role app_owner;
-- 0010: audit rows for sign-in, sign-out and password events (T0.12 part 4). Same pattern as 0009:
-- the row is written inside the same SECURITY DEFINER statement that makes the change, so both
-- happen or neither does, the row has a null workspace_id (app_user can neither read nor write it),
-- and the actor is the user the session or token belongs to. Signatures, owner, search_path and
-- EXECUTE grants are unchanged (create or replace keeps them); the definer function count stays 28.
-- No password, hash, token or token hash is ever written to a row. Only the keyed ip_hash that
-- auth_create_session already receives is stored, and only for sign-in.

create or replace function auth_create_session(
  p_user_id uuid, p_token_hash text, p_user_agent text, p_ip_hash text, p_expires_at timestamptz
) returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with s as (
      insert into public.sessions (user_id, token_hash, user_agent, ip_hash, expires_at)
      values (p_user_id, p_token_hash, p_user_agent, p_ip_hash, p_expires_at)
      returning id
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, ip_hash)
      select null, p_user_id, 'auth.login', 'session', s.id::text, p_ip_hash from s
      returning 1
    )
    select id from s
  $$;

create or replace function auth_revoke_session(p_token_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.sessions set revoked_at = now()
      where token_hash = p_token_hash and revoked_at is null
      returning id, user_id
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
      select null, r.user_id, 'auth.logout', 'session', r.id::text from r
      returning 1
    )
    select exists (select 1 from r)
  $$;

create or replace function auth_revoke_all_sessions(p_user_id uuid)
  returns integer
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.sessions set revoked_at = now()
      where user_id = p_user_id and revoked_at is null
      returning 1
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
      select null, p_user_id, 'auth.logout_all', 'user', p_user_id::text,
             jsonb_build_object('revoked', (select count(*) from r))
       where exists (select 1 from r)
      returning 1
    )
    select count(*)::integer from r
  $$;

-- A null hash removes the password (an OAuth login taking over an unverified account).
create or replace function auth_set_password(p_user_id uuid, p_password_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.users set password_hash = p_password_hash, updated_at = now()
      where id = p_user_id
      returning 1
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
      select null, p_user_id,
             case when p_password_hash is null then 'auth.password_remove' else 'auth.password_set' end,
             'user', p_user_id::text
        from r
      returning 1
    )
    select exists (select 1 from r)
  $$;
