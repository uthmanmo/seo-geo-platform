set local role app_owner;
-- 0024: G1. The staff job overview (/admin/jobs) was switched off in production because the web login
-- should not read the queue tables directly. This function is the one door: staff only (auth_is_staff,
-- 0019), counts per queue and state, nothing else (no payloads, no job ids, no workspace ids). Same rules
-- as 0002 and 0019: SECURITY DEFINER, fixed search_path, EXECUTE revoked from public and granted to
-- app_user only. It is plpgsql so it can be created before the queue tables exist (they are installed by
-- the queue install step); until then it returns no rows. No data is changed by this migration.

create function sv_job_overview(p_user_id uuid)
  returns table (queue_name text, state text, n bigint)
  language plpgsql stable security definer
  set search_path = pg_catalog, public
  as $$
  begin
    if p_user_id is null or not public.auth_is_staff(p_user_id) then
      raise exception 'staff only' using errcode = '42501';
    end if;
    if to_regclass('pgboss.job') is null then
      return;
    end if;
    return query
      select j.name::text, j.state::text, count(*)::bigint
      from pgboss.job j
      group by j.name, j.state;
  end
  $$;

revoke all on function sv_job_overview(uuid) from public;
grant execute on function sv_job_overview(uuid) to app_user;
