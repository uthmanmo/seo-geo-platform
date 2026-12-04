set local role app_owner;
-- 0009: audit rows for user-level events (T0.12 part 3). A profile change and a session revoke
-- belong to a user, not a workspace, so the row has a null workspace_id, which app_user can neither
-- read nor write (0002). The row is therefore written inside the same SECURITY DEFINER statement
-- that makes the change: both happen or neither does, the actor is the user the function was given
-- (the web layer takes it from the session), and app_user still has no way to write a null-workspace row.
-- The profile row records the new locale and numbering system but never the display name.

create policy owner_insert on audit_log for insert to app_owner with check (true);

create or replace function auth_update_profile(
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
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
      select null, p_user_id, 'profile.update', 'user', p_user_id::text,
             jsonb_build_object('locale', p_locale, 'numbering_system', p_numbering_system)
        from r
      returning 1
    )
    select exists (select 1 from r)
  $$;

create or replace function auth_revoke_session_by_id(p_user_id uuid, p_session_id uuid)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      update public.sessions set revoked_at = now()
      where id = p_session_id and user_id = p_user_id and revoked_at is null
      returning 1
    ), a as (
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
      select null, p_user_id, 'session.revoke', 'session', p_session_id::text
        from r
      returning 1
    )
    select exists (select 1 from r)
  $$;
