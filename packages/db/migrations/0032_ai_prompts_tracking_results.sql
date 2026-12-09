set local role app_owner;
-- 0032: ADR-016 slice B. The tracked prompts of a workspace, and one stored result per prompt, engine and
-- ISO week (owner decision: one sample per prompt per engine per week). Results are append-only. A prompt
-- is switched off with `active`, never deleted, so its history stays. The plan limit on active prompts
-- and the weekly claim live in the service and in ai_tracking_runs (migration 0028); `run_id` points at
-- the counted run row. A failed run is voided and has no result row. No answer text is stored: counts
-- and source links only, like ai_check_results. The engine column is internal and never shown.

create table ai_prompts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  prompt text not null check (char_length(btrim(prompt)) between 3 and 500),
  lang text not null check (lang in ('ar', 'en')),
  target text not null check (char_length(btrim(target)) between 2 and 120),
  active boolean not null default true,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create index ai_prompts_ws_idx on ai_prompts (workspace_id, active, created_at);

create table ai_tracking_results (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  prompt_id uuid not null,
  engine text not null check (char_length(engine) between 1 and 60),
  week text not null check (week ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  run_id uuid not null references ai_tracking_runs (id),
  returned int not null check (returned = 1),
  mentioned int not null check (mentioned between 0 and 1),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) <= 20),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, prompt_id) references ai_prompts (workspace_id, id),
  unique (workspace_id, prompt_id, engine, week),
  unique (run_id)
);
create index ai_tracking_results_prompt_idx on ai_tracking_results (workspace_id, prompt_id, week desc);

create function ai_tracking_results_append_only() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'ai_tracking_results is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;
create trigger ai_tracking_results_no_update before update or delete on ai_tracking_results
  for each row execute function ai_tracking_results_append_only();
create trigger ai_tracking_results_no_truncate before truncate on ai_tracking_results
  for each statement execute function ai_tracking_results_append_only();

alter table ai_prompts enable row level security;
alter table ai_prompts force row level security;
create policy ai_prompts_select on ai_prompts for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy ai_prompts_insert on ai_prompts for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy ai_prompts_update on ai_prompts for update to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
revoke all on ai_prompts from public;
revoke all on ai_prompts from app_user;
grant select, insert on ai_prompts to app_user;
grant update (active, updated_at) on ai_prompts to app_user;

alter table ai_tracking_results enable row level security;
alter table ai_tracking_results force row level security;
create policy ai_tracking_results_select on ai_tracking_results for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy ai_tracking_results_insert on ai_tracking_results for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
revoke all on ai_tracking_results from public;
revoke all on ai_tracking_results from app_user;
grant select, insert on ai_tracking_results to app_user;
