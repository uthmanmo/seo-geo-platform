set local role app_owner;
-- 0007: settings page support (T0.11 step 5c). One digit-preference column and five narrow
-- SECURITY DEFINER functions. app_user still cannot read or write users or sessions directly.
-- Same rules as 0002: fixed search_path, schema-qualified, EXECUTE for app_user only.

alter table users
  add column numbering_system text not null default 'latn'
  check (numbering_system in ('latn', 'arab'));

create function auth_get_preferences(p_user_id uuid)
  returns table (display_name text, locale text, numbering_system text)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select u.display_name, u.locale, u.numbering_system
    from public.users u where u.id = p_user_id and not u.is_disabled
  $$;

-- Returns false when the user does not exist or is disabled. The caller validates the values
-- (name length, locale, digits); the table checks stay as the last line of defence.
create function auth_update_profile(
  p_user_id uuid, p_display_name text, p_locale text, p_numbering_system text
) returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.users
         set display_name = p_display_name, locale = p_locale,
             numbering_system = p_numbering_system, updated_at = now()
       where id = p_user_id and not is_disabled
      returning 1
    )
    select exists (select 1 from r)
  $$;

-- Active sessions of one user. Never returns the token hash or the ip hash.
create function auth_list_sessions(p_user_id uuid)
  returns table (
    session_id uuid, user_agent text, created_at timestamptz,
    last_seen_at timestamptz, expires_at timestamptz
  )
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select s.id, s.user_agent, s.created_at, s.last_seen_at, s.expires_at
    from public.sessions s
    where s.user_id = p_user_id and s.revoked_at is null and s.expires_at > now()
    order by s.last_seen_at desc, s.id
  $$;

-- Revokes one session, only if it belongs to p_user_id. False otherwise (same answer for a
-- session that does not exist and one that belongs to someone else).
create function auth_revoke_session_by_id(p_user_id uuid, p_session_id uuid)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.sessions set revoked_at = now()
      where id = p_session_id and user_id = p_user_id and revoked_at is null
      returning 1
    )
    select exists (select 1 from r)
  $$;

-- Display names of the members of a workspace. The caller must be a member (app.user_id is
-- checked inside); no email is returned.
create function workspace_member_names(p_workspace_id uuid)
  returns table (user_id uuid, display_name text)
  language plpgsql stable security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
  begin
    if v_user is null or not exists (
      select 1 from public.memberships m
      where m.workspace_id = p_workspace_id and m.user_id = v_user
    ) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    return query
      select m.user_id, u.display_name
      from public.memberships m join public.users u on u.id = m.user_id
      where m.workspace_id = p_workspace_id
      order by m.created_at, m.user_id;
  end
  $$;

revoke all on function
  auth_get_preferences(uuid),
  auth_update_profile(uuid, text, text, text),
  auth_list_sessions(uuid),
  auth_revoke_session_by_id(uuid, uuid),
  workspace_member_names(uuid)
  from public;
grant execute on function
  auth_get_preferences(uuid),
  auth_update_profile(uuid, text, text, text),
  auth_list_sessions(uuid),
  auth_revoke_session_by_id(uuid, uuid),
  workspace_member_names(uuid)
  to app_user;
