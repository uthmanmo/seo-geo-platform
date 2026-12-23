set local role app_owner;

-- Existing memberships are not fine-grained grants. Do not backfill or set a default role.
alter table staff_members add column staff_role text
  check (staff_role in ('super_admin', 'ops_admin', 'analyst', 'security_officer'));

-- No list or arbitrary-user lookup: the claimed identity must match the current session,
-- and that exact session must still have proof from the current TOTP enrollment.
create function auth_staff_flag_read_role(p_user_id uuid, p_token_hash text) returns text
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select sm.staff_role
      from public.staff_members sm
      join public.users u on u.id = sm.user_id
      join public.sessions s on s.user_id = u.id
      where u.id = p_user_id and not u.is_disabled and u.email_verified_at is not null
        and s.token_hash = p_token_hash and public.auth_session_has_totp(s.token_hash)
  $$;

revoke all on function auth_staff_flag_read_role(uuid, text) from public;
grant execute on function auth_staff_flag_read_role(uuid, text) to app_user;
