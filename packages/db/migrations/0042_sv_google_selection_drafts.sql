set local role app_owner;
-- Offline source. No provider requests, live schema changes, mutating draft grant, or cleanup path.
create function sv_google_active_actor_session(p_session_id uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select exists (
      select 1 from public.sessions s join public.users u on u.id=s.user_id
       where s.id=p_session_id and s.user_id=nullif(current_setting('app.user_id',true),'')::uuid
         and s.revoked_at is null and s.expires_at > statement_timestamp() and not u.is_disabled
    )
  $$;
revoke all on function sv_google_active_actor_session(uuid) from public;
grant execute on function sv_google_active_actor_session(uuid) to app_user;

create table sv_google_selection_drafts (
  workspace_id uuid not null references workspaces(id),
  site_id uuid not null,
  actor_id uuid not null references users(id),
  session_id uuid not null,
  provider text not null check (provider in ('gsc','ga4')),
  handle_digest text not null check (handle_digest ~ '^[A-Za-z0-9_-]{43}$'),
  sealed_grant text not null check (sealed_grant like 'enc:v1:%' and char_length(sealed_grant) between 24 and 16384),
  sealed_ticket text not null check (sealed_ticket like 'enc:v1:%' and char_length(sealed_ticket) between 24 and 150000),
  created_at timestamptz not null default statement_timestamp(),
  expires_at timestamptz not null,
  primary key (workspace_id, handle_digest),
  foreign key (site_id, workspace_id) references sv_sites(id,workspace_id),
  check (expires_at > created_at and expires_at <= created_at + interval '5 minutes')
);
alter table sv_google_selection_drafts enable row level security;
alter table sv_google_selection_drafts force row level security;
create policy sv_google_draft_scope on sv_google_selection_drafts for all to app_user
  using (
    workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid
    and actor_id=nullif(current_setting('app.user_id',true),'')::uuid
    and session_id=nullif(current_setting('app.google_session_id',true),'')::uuid
    and current_member_role() in ('owner','admin')
    and sv_google_active_actor_session(session_id)
    and expires_at > statement_timestamp()
    and exists (select 1 from sv_sites s where s.workspace_id=sv_google_selection_drafts.workspace_id and s.id=sv_google_selection_drafts.site_id and s.status='verified' and s.archived_at is null)
  );
revoke all on sv_google_selection_drafts from public, app_user;
grant select on sv_google_selection_drafts to app_user;
grant insert (workspace_id,site_id,actor_id,session_id,provider,handle_digest,sealed_grant,sealed_ticket,expires_at) on sv_google_selection_drafts to app_user;
