set local role app_owner;
-- Member report preflight. Never returns property, ciphertext or disconnected metadata.
create function sv_google_report_live_revision(p_workspace uuid,p_site uuid,p_provider text,p_session uuid)
  returns integer language sql stable security definer set search_path = pg_catalog, public
  as $$
    select c.revision from public.sv_google_connections c
      join public.sv_sites s on s.workspace_id=c.workspace_id and s.id=c.site_id
     where p_workspace=nullif(current_setting('app.workspace_id',true),'')::uuid
       and public.current_member_role() is not null and public.sv_google_active_actor_session(p_session)
       and c.workspace_id=p_workspace and c.site_id=p_site and c.provider=p_provider
       and c.status='connected' and s.status='verified' and s.archived_at is null
       and c.host_filter=s.domain::text and c.origin='https://' || s.domain::text
  $$;
revoke all on function sv_google_report_live_revision(uuid,uuid,text,uuid) from public;
grant execute on function sv_google_report_live_revision(uuid,uuid,text,uuid) to app_user;
