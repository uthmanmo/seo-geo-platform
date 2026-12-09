set local role app_owner;
-- 0033: ADR-016 slice B part 2. The weekly tracking job needs to know which workspaces to run, across
-- workspaces, as the job role (no workspace context, like sv_audit_runs_to_dispatch in 0022). The function
-- returns ids and the stored plan only, for workspaces that are not on basic and have at least one active
-- prompt, oldest first. It reads nothing else and writes nothing.

-- The function runs as the owner, and ai_prompts has forced row security, so the owner needs a select policy
-- (same as owner_select_dispatch in 0022).
create policy owner_select_ai_prompts on ai_prompts for select to app_owner using (true);

create function ai_tracking_workspaces(p_limit integer)
  returns table (workspace_id uuid, plan text)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select w.id, w.plan from public.workspaces w
    where w.plan <> 'basic'
      and exists (select 1 from public.ai_prompts p where p.workspace_id = w.id and p.active)
    order by w.created_at, w.id
    limit least(greatest(p_limit, 1), 1000)
  $$;

revoke all on function ai_tracking_workspaces(integer) from public;
grant execute on function ai_tracking_workspaces(integer) to app_user;
