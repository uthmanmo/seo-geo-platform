set local role app_owner;
-- Offline guarded connect path. The site table owns a verified host, not a scheme.
-- This first path accepts only the derived HTTPS origin; HTTP remains unsupported.
-- Serialize by site and retain current authorization through transaction end.
create policy owner_google_guard_site_lock on sv_sites for update to app_owner
  using (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid)
  with check (false);
create policy owner_google_guard_connections on sv_google_connections for all to app_owner
  using (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid)
  with check (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid);

create function sv_google_commit_selection(
  p_workspace uuid, p_site uuid, p_provider text, p_property text, p_origin text, p_host text,
  p_sealed text, p_actor uuid, p_revision integer, p_session uuid, p_deadline timestamptz
) returns integer
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    actual_host text;
    actual_session_expiry timestamptz;
    write_time timestamptz;
    committed_revision integer;
    current_revision integer;
  begin
    if p_workspace is null or p_actor is null or p_revision is null or p_revision < 0 or p_revision >= 2147483647
       or p_workspace is distinct from nullif(current_setting('app.workspace_id',true),'')::uuid
       or p_actor is distinct from nullif(current_setting('app.user_id',true),'')::uuid then
      return null;
    end if;
    select s.domain::text into actual_host from public.sv_sites s
      where s.workspace_id=p_workspace and s.id=p_site and s.status='verified' and s.archived_at is null
      for no key update;
    if actual_host is null or p_host is distinct from actual_host
       or p_origin is distinct from 'https://' || actual_host then return null; end if;
    perform 1 from public.memberships m
      where m.workspace_id=p_workspace and m.user_id=p_actor and m.role in ('owner','admin') for share;
    if not found then return null; end if;
    perform 1 from public.users u where u.id=p_actor and not u.is_disabled for share;
    if not found then return null; end if;
    select s.expires_at into actual_session_expiry from public.sessions s
      where s.id=p_session and s.user_id=p_actor and s.revoked_at is null for share;
    if not found then return null; end if;
    -- A concurrent direct disconnect can lock the connection without locking the site.
    select g.revision into current_revision from public.sv_google_connections g
      where g.workspace_id=p_workspace and g.site_id=p_site and g.provider=p_provider for no key update;
    if coalesce(current_revision,0) <> p_revision then return null; end if;
    -- Use the wall clock after locks, not the time the statement or transaction began.
    write_time := clock_timestamp();
    if p_deadline is null or not isfinite(p_deadline) or p_deadline <= write_time
      or p_deadline > write_time + interval '5 minutes' or actual_session_expiry <= write_time then
      return null;
    end if;
    if p_revision = 0 then
      insert into public.sv_google_connections (workspace_id,site_id,provider,property_ref,origin,host_filter,sealed_grant,changed_by)
        values (p_workspace,p_site,p_provider,p_property,p_origin,p_host,p_sealed,p_actor)
        on conflict (workspace_id,site_id,provider) do nothing returning revision into committed_revision;
    else
      update public.sv_google_connections set property_ref=p_property,origin=p_origin,host_filter=p_host,
        sealed_grant=p_sealed,changed_by=p_actor,status='connected',revision=revision+1
        where workspace_id=p_workspace and site_id=p_site and provider=p_provider and revision=p_revision
        returning revision into committed_revision;
    end if;
    return committed_revision;
  end
  $$;
revoke all on function sv_google_commit_selection(uuid,uuid,text,text,text,text,text,uuid,integer,uuid,timestamptz) from public;
grant execute on function sv_google_commit_selection(uuid,uuid,text,text,text,text,text,uuid,integer,uuid,timestamptz) to app_user;

-- Direct app_user writes may disconnect an existing binding, but may not connect or rebind it.
create policy sv_google_no_direct_connect on sv_google_connections as restrictive for insert to app_user
  with check (false);
create policy sv_google_only_direct_disconnect on sv_google_connections as restrictive for update to app_user
  with check (status='disconnected');
