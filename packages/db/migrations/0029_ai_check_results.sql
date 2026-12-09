set local role app_owner;
-- 0029: ADR-016 slice 5. Stored result of one manual AI visibility check (3 samples of one prompt).
-- Append-only, like credit_ledger. check_id is the same uuid as the ledger key check:<id>, so one
-- check is one row and a repeated request finds the same row. sources holds links only (url and
-- optional title); the engine and model are not stored here, the customer view never shows them.
-- prompt_id has no foreign key yet: the prompts table does not exist.

create table ai_check_results (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  check_id uuid not null,
  requested_by uuid not null references users (id),
  prompt text not null check (char_length(btrim(prompt)) between 3 and 500),
  lang text not null check (lang in ('ar', 'en')),
  target text not null check (char_length(btrim(target)) between 2 and 120),
  cost_class text not null check (cost_class in ('standard', 'premium')),
  requested int not null check (requested between 1 and 3),
  returned int not null check (returned between 1 and 3 and returned <= requested),
  mentioned int not null check (mentioned between 0 and 3 and mentioned <= returned),
  credits_charged int not null check (credits_charged >= 1),
  sources jsonb not null default '[]'::jsonb check (jsonb_typeof(sources) = 'array' and jsonb_array_length(sources) <= 20),
  created_at timestamptz not null default now(),
  unique (workspace_id, check_id)
);
create index ai_check_results_ws_created_idx on ai_check_results (workspace_id, created_at desc);

create function ai_check_results_append_only() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'ai_check_results is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;
create trigger ai_check_results_no_update before update or delete on ai_check_results
  for each row execute function ai_check_results_append_only();

alter table ai_check_results enable row level security;
alter table ai_check_results force row level security;
create policy ai_check_results_select on ai_check_results for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy ai_check_results_insert on ai_check_results for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);

revoke all on ai_check_results from public;
revoke all on ai_check_results from app_user;
grant select, insert on ai_check_results to app_user;

create trigger ai_check_results_no_truncate before truncate on ai_check_results
  for each statement execute function ai_check_results_append_only();
