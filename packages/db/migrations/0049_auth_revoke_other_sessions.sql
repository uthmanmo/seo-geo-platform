set local role app_owner;

-- Authenticate and exclude the same exact session, with no caller-supplied excluded ID.
-- NULL means the proof failed; zero means the account was already signed out elsewhere.
create function auth_revoke_other_sessions(p_user_id uuid, p_token_hash text) returns integer
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    caller_session uuid;
    revoked_count integer;
    checked_at timestamptz;
  begin
    -- Serialize two bulk revocations by this account before locking either current session.
    -- Require the token match before taking a user lock, then recheck after taking it.
    perform 1 from public.users u
      where u.id = p_user_id and not u.is_disabled and u.email_verified_at is not null
        and exists (select 1 from public.sessions s where s.user_id = u.id
          and s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > clock_timestamp())
      for no key update;
    if not found then return null; end if;

    select s.id into caller_session from public.sessions s
      where s.user_id = p_user_id and s.token_hash = p_token_hash
        and s.revoked_at is null and s.expires_at > clock_timestamp()
      for no key update;
    if not found then return null; end if;

    checked_at := clock_timestamp();
    if not exists (select 1 from public.sessions s where s.id = caller_session
      and s.expires_at > checked_at) then return null; end if;

    update public.sessions s set revoked_at = checked_at
      where s.user_id = p_user_id and s.id <> caller_session
        and s.revoked_at is null and s.expires_at > checked_at;
    get diagnostics revoked_count = row_count;
    if revoked_count > 0 then
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
      values (null, p_user_id, 'auth.logout_other_sessions', 'user', p_user_id::text,
        jsonb_build_object('revoked', revoked_count));
    end if;
    return revoked_count;
  end
  $$;

revoke all on function auth_revoke_other_sessions(uuid, text) from public;
grant execute on function auth_revoke_other_sessions(uuid, text) to app_user;
