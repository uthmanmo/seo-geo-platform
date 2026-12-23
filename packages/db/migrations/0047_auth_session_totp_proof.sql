set local role app_owner;

-- The normal session function does not mark a second factor. Old sessions remain unmarked.
alter table sessions add column totp_enrollment_at timestamptz;

-- Called only by the trusted auth service after its TOTP verifier has accepted the response.
-- Consume the exact pending login and mint a fresh, auditable session in the same transaction.
create function auth_start_totp_session(
  p_pending_hash text, p_user_id uuid, p_session_hash text, p_user_agent text,
  p_ip_hash text, p_expires_at timestamptz
) returns uuid
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    session_id uuid;
    enrollment_at timestamptz;
  begin
    select m.enabled_at into enrollment_at
      from public.user_mfa m join public.users u on u.id = m.user_id
      where m.user_id = p_user_id and m.enabled_at is not null and m.removed_at is null
        and not u.is_disabled
      for share of m;
    if enrollment_at is null then return null; end if;
    update public.mfa_pending_logins p set used_at = now()
      where p.token_hash = p_pending_hash and p.user_id = p_user_id
        and p.used_at is null and p.expires_at > now() and enrollment_at <= p.created_at;
    if not found then return null; end if;
    session_id := public.auth_create_session(p_user_id, p_session_hash, p_user_agent, p_ip_hash, p_expires_at);
    update public.sessions s set totp_enrollment_at = enrollment_at where s.id = session_id and s.user_id = p_user_id;
    return session_id;
  end
  $$;

create function auth_session_has_totp(p_token_hash text) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select exists (
      select 1 from public.sessions s join public.user_mfa m on m.user_id = s.user_id
      where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now()
        and m.removed_at is null and m.enabled_at is not null and s.totp_enrollment_at = m.enabled_at
    )
  $$;

revoke all on function auth_start_totp_session(text, uuid, text, text, text, timestamptz), auth_session_has_totp(text) from public;
grant execute on function auth_start_totp_session(text, uuid, text, text, text, timestamptz), auth_session_has_totp(text) to app_user;
