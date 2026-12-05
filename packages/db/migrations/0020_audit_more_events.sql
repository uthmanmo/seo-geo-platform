set local role app_owner;
-- 0020: more audit rows (G2). Same pattern as 0009 and 0010: the row is written inside the same
-- SECURITY DEFINER statement that makes the change, with a null workspace_id (app_user can neither
-- read nor write such rows), so both happen or neither does. No password, hash, token or token hash
-- is ever written. Signatures, owner, search_path and EXECUTE grants of changed functions are
-- unchanged (create or replace keeps them).
--
-- Adds: auth.signup, auth.email_verified (only the first time), auth.verify_requested and
-- auth.reset_requested (a token was issued; never the token), auth.oauth_link (provider name only),
-- auth.login_failed (new function, at most one row per user per minute so a guessing attack cannot
-- flood the table, and only for an existing account so unknown addresses are not recorded), and
-- staff.grant, staff.update, staff.revoke, staff.truncate (a trigger on staff_members, so a manual
-- change by the database owner is recorded too).

-- The failed-login limiter has to read recent rows from inside a definer function, which runs as
-- app_owner. app_owner is the role that owns the tables and already bypasses nothing under forced
-- RLS, so it needs its own select policy. app_user is unchanged.
create policy owner_select on audit_log for select to app_owner using (true);

create or replace function auth_create_user(p_email citext, p_password_hash text, p_display_name text, p_locale text)
  returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with u as (
      insert into public.users (email, password_hash, display_name, locale)
      values (p_email, p_password_hash, p_display_name, p_locale)
      returning id
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
      select null, u.id, 'auth.signup', 'user', u.id::text from u
      returning 1
    )
    select id from u
  $$;

create or replace function auth_mark_email_verified(p_user_id uuid, p_email citext)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with before as (
      select id, email_verified_at is null as first_time
      from public.users where id = p_user_id and email = p_email and not is_disabled
      for update
    ), r as (
      update public.users
      set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
      where id in (select id from before)
      returning id
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
      select null, b.id, 'auth.email_verified', 'user', b.id::text
        from before b join r on r.id = b.id where b.first_time
      returning 1
    )
    select exists (select 1 from r)
  $$;

create or replace function auth_create_email_token(
  p_user_id uuid, p_email citext, p_purpose text, p_token_hash text,
  p_workspace_id uuid, p_role text, p_expires_at timestamptz
) returns uuid
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare v_id uuid;
  begin
    if p_purpose = 'invite' then
      raise exception 'invites are created with workspace_invite_create' using errcode = '42501';
    end if;
    insert into public.email_tokens (user_id, email, purpose, token_hash, workspace_id, role, expires_at)
    values (p_user_id, p_email, p_purpose, p_token_hash, p_workspace_id, p_role, p_expires_at)
    returning id into v_id;
    if p_user_id is not null and p_purpose in ('verify_email', 'reset_password') then
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
      values (null, p_user_id,
              case p_purpose when 'reset_password' then 'auth.reset_requested' else 'auth.verify_requested' end,
              'user', p_user_id::text);
    end if;
    return v_id;
  end
  $$;

create or replace function auth_link_oauth_account(p_user_id uuid, p_provider text, p_provider_account_id text)
  returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with o as (
      insert into public.oauth_accounts (user_id, provider, provider_account_id)
      values (p_user_id, p_provider, p_provider_account_id)
      on conflict (provider, provider_account_id) do nothing
      returning id
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
      select null, p_user_id, 'auth.oauth_link', 'user', p_user_id::text,
             jsonb_build_object('provider', p_provider)
        from o
      returning 1
    )
    select id from o
  $$;

-- Records one failed sign-in for an existing account. Returns true when a row was written. No row
-- for an unknown user id, and none when this user already has a failed-sign-in row in the last
-- 60 seconds, so the table grows by at most one row per user per minute whatever an attacker does.
create function auth_record_login_failure(p_user_id uuid, p_ip_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, ip_hash)
      select null, u.id, 'auth.login_failed', 'user', u.id::text, p_ip_hash
        from public.users u
       where u.id = p_user_id
         and not exists (
           select 1 from public.audit_log l
            where l.actor_user_id = u.id and l.action = 'auth.login_failed'
              and l.created_at > now() - interval '60 seconds'
         )
      returning 1
    )
    select exists (select 1 from a)
  $$;

revoke all on function auth_record_login_failure(uuid, text) from public;
grant execute on function auth_record_login_failure(uuid, text) to app_user;

-- Staff changes. Not SECURITY DEFINER: only app_owner can write staff_members, and app_owner has the
-- audit insert policy. Runs for every write to staff_members, whoever makes it. The actor is null (a
-- manual change has no app user); the database login that made it is kept in meta. The note is not
-- copied.
create function staff_members_audit()
  returns trigger
  language plpgsql volatile
  set search_path = pg_catalog, public
  as $$
  begin
    if tg_op = 'TRUNCATE' then
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, meta)
      values (null, null, 'staff.truncate', 'staff', jsonb_build_object('db_login', session_user));
      return null;
    end if;
    insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
    values (
      null, null,
      case tg_op when 'INSERT' then 'staff.grant' when 'UPDATE' then 'staff.update' else 'staff.revoke' end,
      'user',
      (case when tg_op = 'DELETE' then old.user_id else new.user_id end)::text,
      jsonb_build_object('db_login', session_user)
    );
    return null;
  end
  $$;
revoke all on function staff_members_audit() from public;

create trigger staff_members_audit_row after insert or update or delete on staff_members
  for each row execute function staff_members_audit();
create trigger staff_members_audit_truncate after truncate on staff_members
  for each statement execute function staff_members_audit();
