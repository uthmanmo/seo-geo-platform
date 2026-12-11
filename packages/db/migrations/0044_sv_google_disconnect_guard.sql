set local role app_owner;
-- Local state only. Retain the sealed grant and all historical data. No provider revocation.
create policy sv_google_guarded_updates_only on sv_google_connections as restrictive for update to app_user
  with check (false);

create function sv_google_disconnect_selection(
  p_workspace uuid, p_site uuid, p_provider text, p_actor uuid, p_revision integer, p_session uuid
) returns integer
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    actual_host text;
    session_expiry timestamptz;
    committed_revision integer;
  begin
    if p_workspace is null or p_actor is null or p_provider is null or p_provider not in ('gsc','ga4')
       or p_revision is null or p_revision < 1 or p_revision >= 2147483647
       or p_workspace is distinct from nullif(current_setting('app.workspace_id',true),'')::uuid
       or p_actor is distinct from nullif(current_setting('app.user_id',true),'')::uuid then
      return null;
    end if;
    -- Use the same lock order as the guarded connection write.
    select s.domain::text into actual_host from public.sv_sites s
      where s.workspace_id=p_workspace and s.id=p_site and s.status='verified' and s.archived_at is null
      for no key update;
    if not found then return null; end if;
    perform 1 from public.memberships m
      where m.workspace_id=p_workspace and m.user_id=p_actor and m.role in ('owner','admin') for share;
    if not found then return null; end if;
    perform 1 from public.users u where u.id=p_actor and not u.is_disabled for share;
    if not found then return null; end if;
    select s.expires_at into session_expiry from public.sessions s
      where s.id=p_session and s.user_id=p_actor and s.revoked_at is null for share;
    if not found then return null; end if;
    perform 1 from public.sv_google_connections g
      where g.workspace_id=p_workspace and g.site_id=p_site and g.provider=p_provider
        and g.status='connected' and g.revision=p_revision and g.host_filter=actual_host
        and g.origin='https://' || actual_host for no key update;
    if not found or session_expiry <= clock_timestamp() then return null; end if;
    update public.sv_google_connections set status='disconnected',revision=revision+1,changed_by=p_actor
      where workspace_id=p_workspace and site_id=p_site and provider=p_provider and revision=p_revision
        and status='connected' returning revision into committed_revision;
    return committed_revision;
  end
  $$;
revoke all on function sv_google_disconnect_selection(uuid,uuid,text,uuid,integer,uuid) from public;
grant execute on function sv_google_disconnect_selection(uuid,uuid,text,uuid,integer,uuid) to app_user;
