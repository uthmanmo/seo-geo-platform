-- 0003: six more SECURITY DEFINER auth functions for T0.5 (verify email, set password, sliding
-- session expiry, OAuth account lookup and link). Same rules as 0002: fixed search_path,
-- schema-qualified names, one narrow job each, EXECUTE revoked from public and granted to app_user.
set local role app_owner;

create function auth_mark_email_verified(p_user_id uuid, p_email citext)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.users
      set email_verified_at = coalesce(email_verified_at, now()), updated_at = now()
      where id = p_user_id and email = p_email and not is_disabled
      returning 1
    )
    select exists (select 1 from r)
  $$;

-- A null hash removes the password (used when an OAuth login takes over an unverified account).
create function auth_set_password(p_user_id uuid, p_password_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.users set password_hash = p_password_hash, updated_at = now()
      where id = p_user_id
      returning 1
    )
    select exists (select 1 from r)
  $$;

-- Sliding expiry with an absolute cap measured from session creation. Returns the new expiry, or
-- null when the session is revoked, expired, or past its absolute lifetime (nothing is changed).
create function auth_touch_session(
  p_token_hash text, p_now timestamptz, p_idle_expires_at timestamptz, p_absolute_seconds integer
) returns timestamptz
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    update public.sessions s
    set last_seen_at = p_now,
        expires_at = least(p_idle_expires_at, s.created_at + make_interval(secs => p_absolute_seconds))
    where s.token_hash = p_token_hash
      and s.revoked_at is null
      and s.expires_at > p_now
      and s.created_at + make_interval(secs => p_absolute_seconds) > p_now
    returning s.expires_at
  $$;

create function auth_find_oauth_account(p_provider text, p_provider_account_id text)
  returns table (user_id uuid)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select o.user_id from public.oauth_accounts o
    where o.provider = p_provider and o.provider_account_id = p_provider_account_id
  $$;

create function auth_find_user_by_id(p_user_id uuid)
  returns table (
    id uuid, email citext, email_verified_at timestamptz, password_hash text,
    display_name text, locale text, is_disabled boolean
  )
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select u.id, u.email, u.email_verified_at, u.password_hash, u.display_name, u.locale, u.is_disabled
    from public.users u where u.id = p_user_id
  $$;

-- Returns the new id, or null when the provider account is already linked (to any user).
create function auth_link_oauth_account(p_user_id uuid, p_provider text, p_provider_account_id text)
  returns uuid
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    insert into public.oauth_accounts (user_id, provider, provider_account_id)
    values (p_user_id, p_provider, p_provider_account_id)
    on conflict (provider, provider_account_id) do nothing
    returning id
  $$;

revoke all on function
  auth_find_user_by_id(uuid),
  auth_mark_email_verified(uuid, citext),
  auth_set_password(uuid, text),
  auth_touch_session(text, timestamptz, timestamptz, integer),
  auth_find_oauth_account(text, text),
  auth_link_oauth_account(uuid, text, text)
  from public;
grant execute on function
  auth_find_user_by_id(uuid),
  auth_mark_email_verified(uuid, citext),
  auth_set_password(uuid, text),
  auth_touch_session(text, timestamptz, timestamptz, integer),
  auth_find_oauth_account(text, text),
  auth_link_oauth_account(uuid, text, text)
  to app_user;
