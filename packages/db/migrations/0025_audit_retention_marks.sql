set local role app_owner;
-- 0025: G2, ADR-011 rule 1. Audit and crawl rows are kept 90 days, then "become eligible for removal".
-- This migration only MARKS which finished runs are past that age. Nothing is deleted, nothing is
-- changed on the runs, findings or any existing table, and nobody gets a DELETE right (ADR-011: real
-- removal needs its own reviewed change). The mark lives in a new table so a finished run stays
-- unchangeable (0018 guard). Retention class: rule 1 (audit and crawl data).
--
--  * sv_audit_retention_marks: one row per marked run. app_user has no access to it at all.
--  * sv_audit_retention_mark(age_days, limit): job only (refuses when a user is set), SECURITY DEFINER,
--    fixed search_path, EXECUTE for app_user only (precedent 0005, 0022, 0023). Marks finished runs
--    (completed, failed, canceled) whose finished_at is at least age_days old and that are not marked
--    yet. Runs that are queued or running are never marked. Safe to run twice: a run is marked once.
--    Returns how many runs it marked. The age is passed in by the job from config, never a constant here.

create table sv_audit_retention_marks (
  run_id uuid primary key,
  workspace_id uuid not null,
  marked_at timestamptz not null default now(),
  foreign key (run_id, workspace_id) references sv_audit_runs (id, workspace_id)
);
create index sv_audit_retention_marks_ws_idx on sv_audit_retention_marks (workspace_id, marked_at);
alter table sv_audit_retention_marks enable row level security;
alter table sv_audit_retention_marks force row level security;
create policy owner_all on sv_audit_retention_marks to app_owner using (true) with check (true);
revoke all on sv_audit_retention_marks from public;
revoke all on sv_audit_retention_marks from app_user;

-- The definer function reads runs as app_owner, which needs a select policy under forced RLS.
create policy owner_select_retention on sv_audit_runs for select to app_owner using (true);

create function sv_audit_retention_mark(p_age_days integer, p_limit integer)
  returns integer
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    marked integer;
  begin
    if nullif(current_setting('app.user_id', true), '') is not null then
      raise exception 'job only' using errcode = '42501';
    end if;
    if p_age_days is null or p_age_days < 1 then
      raise exception 'bad age' using errcode = '22023';
    end if;
    with c as (
      select r.id, r.workspace_id from public.sv_audit_runs r
        where r.status in ('completed', 'failed', 'canceled')
          and r.finished_at is not null
          and r.finished_at <= now() - make_interval(days => p_age_days)
          and not exists (select 1 from public.sv_audit_retention_marks m where m.run_id = r.id)
        order by r.finished_at, r.id
        limit least(greatest(coalesce(p_limit, 1), 1), 1000)
    ), i as (
      insert into public.sv_audit_retention_marks (run_id, workspace_id)
        select c.id, c.workspace_id from c
        on conflict (run_id) do nothing
        returning 1
    )
    select count(*)::integer into marked from i;
    return marked;
  end
  $$;

revoke all on function sv_audit_retention_mark(integer, integer) from public;
grant execute on function sv_audit_retention_mark(integer, integer) to app_user;
