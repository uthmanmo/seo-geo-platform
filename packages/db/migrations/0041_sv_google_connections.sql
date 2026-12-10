set local role app_owner;
-- Code only. Connected grant storage; no provider calls, live flags or deletion rights.
create table sv_google_connections (
  workspace_id uuid not null references workspaces (id),
  site_id uuid not null,
  provider text not null check (provider in ('gsc','ga4')),
  property_ref text not null check (char_length(property_ref) between 1 and 512),
  origin text not null,
  host_filter text not null check (char_length(host_filter) between 1 and 253),
  sealed_grant text not null check (char_length(sealed_grant) between 24 and 16384 and sealed_grant like 'enc:v1:%'),
  revision integer not null default 1 check (revision > 0),
  status text not null default 'connected' check (status in ('connected','disconnected')),
  changed_by uuid not null references users (id),
  updated_at timestamptz not null default now(),
  primary key (workspace_id,site_id,provider),
  foreign key (site_id,workspace_id) references sv_sites (id,workspace_id),
  check (origin in ('https://' || host_filter, 'http://' || host_filter)),
  check ((provider = 'gsc' and property_ref in ('sc-domain:' || host_filter, origin || '/'))
      or (provider = 'ga4' and property_ref ~ '^properties/[1-9][0-9]*$'))
);

create function sv_google_connection_revision() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    if new.revision <> old.revision + 1 then
      raise exception 'invalid Google connection revision' using errcode = '23514';
    end if;
    if new.status = 'disconnected' and (
      old.status <> 'connected' or new.property_ref <> old.property_ref
      or new.origin <> old.origin or new.host_filter <> old.host_filter
      or new.sealed_grant <> old.sealed_grant
    ) then
      raise exception 'disconnect cannot replace Google connection binding' using errcode = '23514';
    end if;
    new.updated_at := now();
    return new;
  end
  $$;
revoke all on function sv_google_connection_revision() from public;
create trigger sv_google_connection_revision_trg before update on sv_google_connections
  for each row execute function sv_google_connection_revision();

alter table sv_google_connections enable row level security;
alter table sv_google_connections force row level security;
create policy sv_google_connections_manager on sv_google_connections for all to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and current_member_role() in ('owner','admin')
  )
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and current_member_role() in ('owner','admin')
    and changed_by = nullif(current_setting('app.user_id', true), '')::uuid
    and (status = 'disconnected' or exists (
      select 1 from sv_sites s where s.workspace_id = sv_google_connections.workspace_id
        and s.id = sv_google_connections.site_id and s.domain::text = sv_google_connections.host_filter
        and s.status = 'verified' and s.archived_at is null
    ))
  );
revoke all on sv_google_connections from public, app_user;
grant select on sv_google_connections to app_user;
grant insert (workspace_id,site_id,provider,property_ref,origin,host_filter,sealed_grant,changed_by) on sv_google_connections to app_user;
grant update (property_ref,origin,host_filter,sealed_grant,revision,status,changed_by) on sv_google_connections to app_user;
