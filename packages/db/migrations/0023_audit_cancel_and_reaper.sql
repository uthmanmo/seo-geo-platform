set local role app_owner;
-- 0023: P1-01C. Cancel a run, and close runs that got stuck. The 0018 guard and policies are NOT
-- changed: a finished run still cannot change, only the job (no user) moves a run, and the web app still
-- has no update right on sv_audit_runs. Both new paths are SECURITY DEFINER functions with a fixed
-- search_path, EXECUTE for app_user only (precedent: 0005, 0022).
--
--  * sv_audit_run_cancel(run): owner or admin of the CURRENT workspace (app.workspace_id and app.user_id
--    must be set, role read by current_member_role()). A queued run becomes canceled at once. A running
--    run only gets cancel_requested_at: the runner reads it (and the status) before each page and ends
--    the run as canceled, keeping the partial findings. A finished run is left as it is.
--  * sv_audit_runs_reap_stale(older_than_seconds, limit): job only (refuses when a user is set). Closes
--    running runs that started longer ago than the given age as failed / timed_out. The age is
--    expireInSeconds + a margin from config, passed in by the worker. The UPDATE re-checks status =
--    'running' and skips locked rows, so a run that finishes at the same moment is never overwritten.
-- Both write one audit_log row in the same statement. The rows hold the run id only.

alter table sv_audit_runs add column cancel_requested_at timestamptz;
-- The column is not user writable: the 0018 column grant is not widened, only the functions below set it.

-- The definer functions run as app_owner, which needs its own update policy under forced RLS.
create policy owner_update_cancel_reap on sv_audit_runs for update to app_owner
  using (true) with check (true);

create function sv_audit_run_cancel(p_run_id uuid)
  returns text
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    ws uuid := nullif(current_setting('app.workspace_id', true), '')::uuid;
    uid uuid := nullif(current_setting('app.user_id', true), '')::uuid;
    st text;
    asked timestamptz;
  begin
    if ws is null or uid is null or coalesce(public.current_member_role(), '') not in ('owner', 'admin') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    select r.status, r.cancel_requested_at into st, asked from public.sv_audit_runs r
      where r.id = p_run_id and r.workspace_id = ws for update;
    if st is null then
      return 'not_found';
    elsif st = 'queued' then
      update public.sv_audit_runs set status = 'canceled', finished_at = now(), cancel_requested_at = now()
        where id = p_run_id and workspace_id = ws and status = 'queued';
      insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
        values (ws, uid, 'audit.run_canceled', 'audit_run', p_run_id::text);
      return 'canceled';
    elsif st = 'running' then
      if asked is null then
        update public.sv_audit_runs set cancel_requested_at = now()
          where id = p_run_id and workspace_id = ws and status = 'running';
        insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
          values (ws, uid, 'audit.run_cancel_requested', 'audit_run', p_run_id::text);
      end if;
      return 'cancel_requested';
    end if;
    return 'finished';
  end
  $$;

revoke all on function sv_audit_run_cancel(uuid) from public;
grant execute on function sv_audit_run_cancel(uuid) to app_user;

create function sv_audit_runs_reap_stale(p_older_than_seconds integer, p_limit integer)
  returns table (out_workspace_id uuid, out_run_id uuid)
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  begin
    if nullif(current_setting('app.user_id', true), '') is not null then
      raise exception 'job only' using errcode = '42501';
    end if;
    if p_older_than_seconds is null or p_older_than_seconds <= 0 then
      raise exception 'bad age' using errcode = '22023';
    end if;
    return query
      with c as (
        select r.id from public.sv_audit_runs r
          where r.status = 'running'
            and r.started_at <= now() - make_interval(secs => p_older_than_seconds)
          order by r.started_at, r.id
          limit least(greatest(coalesce(p_limit, 1), 1), 1000)
          for update skip locked
      ), u as (
        update public.sv_audit_runs r
          set status = 'failed', failure_code = 'timed_out', finished_at = now()
          from c where r.id = c.id and r.status = 'running'
          returning r.workspace_id as w, r.id as i
      ), a as (
        insert into public.audit_log (workspace_id, actor_user_id, action, target_type, target_id)
          select u.w, null, 'audit.run_timed_out', 'audit_run', u.i::text from u
          returning 1
      )
      select u.w, u.i from u;
  end
  $$;

revoke all on function sv_audit_runs_reap_stale(integer, integer) from public;
grant execute on function sv_audit_runs_reap_stale(integer, integer) to app_user;
