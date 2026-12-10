set local role app_owner;
-- Storage only. No provisioning, flag updates, cleanup job or Google connection.
create table sv_google_pending (
  workspace_id uuid not null references workspaces (id),
  site_id uuid not null,
  actor_id uuid not null references users (id),
  session_id uuid not null,
  provider text not null check (provider in ('gsc','ga4')),
  state_digest text not null check (state_digest ~ '^[A-Za-z0-9_-]{43}$'),
  sealed_verifier text not null check (char_length(sealed_verifier) between 24 and 512 and sealed_verifier like 'enc:v1:%'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  primary key (workspace_id, state_digest),
  foreign key (site_id, workspace_id) references sv_sites (id,workspace_id),
  check (expires_at > created_at and expires_at <= created_at + interval '5 minutes'),
  check (consumed_at is null or (consumed_at >= created_at and consumed_at < expires_at))
);

alter table sv_google_pending enable row level security;
alter table sv_google_pending force row level security;
-- Unlike unattended audit jobs, userless contexts cannot handle authorization material.
create policy sv_google_pending_actor on sv_google_pending for all to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and actor_id = nullif(current_setting('app.user_id', true), '')::uuid
    and current_member_role() in ('owner', 'admin')
  )
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and actor_id = nullif(current_setting('app.user_id', true), '')::uuid
    and current_member_role() in ('owner', 'admin')
  );
create policy sv_google_pending_insert_verified on sv_google_pending as restrictive for insert to app_user
  with check (exists (select 1 from sv_sites s where s.workspace_id = sv_google_pending.workspace_id and s.id = sv_google_pending.site_id and s.status = 'verified' and s.archived_at is null));
create policy sv_google_pending_consume_once on sv_google_pending as restrictive for update to app_user
  using (
    consumed_at is null and expires_at > now()
    and exists (select 1 from sv_sites s where s.workspace_id = sv_google_pending.workspace_id and s.id = sv_google_pending.site_id and s.status = 'verified' and s.archived_at is null)
  )
  with check (consumed_at is not null);

revoke all on sv_google_pending from public, app_user;
grant select on sv_google_pending to app_user;
grant insert (workspace_id,site_id,actor_id,session_id,provider,state_digest,sealed_verifier,expires_at) on sv_google_pending to app_user;
grant update (consumed_at) on sv_google_pending to app_user;
