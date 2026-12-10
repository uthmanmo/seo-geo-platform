set local role app_owner;
-- 0038: US-1.4 weekly scheduled audits. Two new columns on sv_sites and one security-definer
-- function that lists due sites for the job role. No existing column, policy, trigger or index
-- changes; the column-level update grant gains the two new columns.
--   * weekly_audit_enabled: the workspace turned the weekly audit on for this site (default off).
--   * weekly_audit_last_at: when the weekly pass last created a run for this site. The due
--     function uses it, so a site is picked at most once per window even across several passes.

alter table sv_sites
  add column weekly_audit_enabled boolean not null default false,
  add column weekly_audit_last_at timestamp with time zone;

-- Re-grant with the full column list (grants are additive): the two new columns become writable
-- by the app role next to the existing four.
grant update (display_name, status, verified_at, archived_at, weekly_audit_enabled, weekly_audit_last_at) on sv_sites to app_user;

-- The function runs as the owner, and sv_sites has forced row security, so the owner needs a
-- select policy (same as owner_select_dispatch in 0022).
create policy owner_select_weekly_audit_sites on sv_sites for select to app_owner using (true);

-- Due sites for the weekly pass, as the job role (no workspace context, like
-- ai_tracking_workspaces in 0033): the toggle is on, the site is verified and not archived, and
-- the pass did not create a run in the last 6 days. Ids only, oldest first, capped.
create function sv_audit_weekly_due_sites(p_limit integer)
  returns table (workspace_id uuid, site_id uuid)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select s.workspace_id, s.id from public.sv_sites s
    where s.weekly_audit_enabled
      and s.status = 'verified'
      and s.archived_at is null
      and (s.weekly_audit_last_at is null or s.weekly_audit_last_at < now() - interval '6 days')
    order by s.created_at, s.id
    limit least(greatest(p_limit, 1), 1000)
  $$;

revoke all on function sv_audit_weekly_due_sites(integer) from public;
grant execute on function sv_audit_weekly_due_sites(integer) to app_user;
