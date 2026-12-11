set local role app_owner;
-- Source only. There is no ingestion writer, deployed migration, or provider access in this slice.
create table sv_google_daily_reports (
  workspace_id uuid not null,
  site_id uuid not null,
  provider text not null check (provider in ('gsc','ga4')),
  connection_revision integer not null check (connection_revision > 0),
  report_day date not null check (isfinite(report_day)),
  source_timezone text not null check (char_length(source_timezone) between 1 and 100),
  source_property text not null check (char_length(source_property) between 1 and 512),
  site_origin text not null,
  site_host text not null check (char_length(site_host) between 1 and 253),
  filter_kind text not null,
  clicks bigint check (clicks between 0 and 9007199254740991),
  sessions bigint check (sessions between 0 and 9007199254740991),
  key_events double precision check (key_events >= 0 and key_events < 'Infinity'::double precision),
  quality text not null check (quality in ('complete','partial')),
  observed_at timestamptz not null check (isfinite(observed_at)),
  primary key (workspace_id,site_id,provider,connection_revision,report_day),
  foreign key (workspace_id,site_id,provider) references sv_google_connections(workspace_id,site_id,provider),
  check (site_origin='https://' || site_host),
  check ((provider='gsc' and filter_kind='gsc_origin_page_prefix' and sessions is null and key_events is null
       and source_property in ('sc-domain:' || site_host, site_origin || '/'))
      or (provider='ga4' and filter_kind='ga4_exact_organic_host' and clicks is null
       and source_property ~ '^properties/[1-9][0-9]{0,30}$'))
);
alter table sv_google_daily_reports enable row level security;
alter table sv_google_daily_reports force row level security;

create policy google_report_owner_lookup on sv_google_daily_reports for select to app_owner
  using (workspace_id=nullif(current_setting('app.workspace_id',true),'')::uuid);

-- The runtime member may see aggregates, never the underlying connection row or sealed grant.
create function sv_google_report_scope_current(
 p_workspace uuid, p_site uuid, p_provider text, p_revision integer, p_day date
) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select coalesce(p_workspace = nullif(current_setting('app.workspace_id',true),'')::uuid
      and public.current_member_role() is not null
      and public.sv_google_active_actor_session(nullif(current_setting('app.google_session_id',true),'')::uuid)
      and exists (
        select 1 from public.sv_google_connections c join public.sv_sites s
        on s.workspace_id=c.workspace_id and s.id=c.site_id
        join public.sv_google_daily_reports r
        on r.workspace_id=c.workspace_id and r.site_id=c.site_id and r.provider=c.provider
          and r.connection_revision=c.revision and r.source_property=c.property_ref
          and r.site_origin=c.origin and r.site_host=c.host_filter
        where r.report_day=p_day and c.workspace_id=p_workspace and c.site_id=p_site and c.provider=p_provider
          and c.revision=p_revision and c.status='connected'
          and s.domain::text=r.site_host
          and s.status='verified' and s.archived_at is null
      ),false)
  $$;
revoke all on function sv_google_report_scope_current(uuid,uuid,text,integer,date) from public;
grant execute on function sv_google_report_scope_current(uuid,uuid,text,integer,date) to app_user;
create policy google_report_current_member on sv_google_daily_reports for select to app_user
  using (sv_google_report_scope_current(workspace_id,site_id,provider,connection_revision,report_day));
revoke all on sv_google_daily_reports from public, app_user;
-- Runtime readers get aggregates and provenance timing, not the property/filter binding.
grant select (workspace_id,site_id,provider,connection_revision,report_day,source_timezone,clicks,sessions,key_events,quality,observed_at)
  on sv_google_daily_reports to app_user;
