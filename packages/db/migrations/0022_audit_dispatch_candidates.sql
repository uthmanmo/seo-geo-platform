set local role app_owner;
-- 0022: P1-01B. The dispatch job has no workspace context, so it needs a way to find queued audit runs
-- across workspaces. Same pattern as 0005 (ledger_expired_reservations): ids only (workspace id and run
-- id; no domain, user or key), read only, EXECUTE for app_user only, fixed search_path. Each run is then
-- handled inside its own workspace by the worker. Runs of sites that are no longer verified are still
-- listed: the worker re-checks the site when it starts the run (loadQueuedRun reads the live status).
-- The age and the limit come from the caller (config); the limit is capped at 1000 here.

create function sv_audit_runs_to_dispatch(p_min_age_seconds integer, p_limit integer)
  returns table (workspace_id uuid, run_id uuid)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select r.workspace_id, r.id from public.sv_audit_runs r
    where r.status = 'queued'
      and r.created_at <= now() - make_interval(secs => greatest(p_min_age_seconds, 0))
    order by r.created_at, r.id
    limit least(greatest(p_limit, 1), 1000)
  $$;

revoke all on function sv_audit_runs_to_dispatch(integer, integer) from public;
grant execute on function sv_audit_runs_to_dispatch(integer, integer) to app_user;

-- app_owner needs to read the table inside the definer function (forced RLS applies to the owner).
create policy owner_select_dispatch on sv_audit_runs for select to app_owner using (true);
