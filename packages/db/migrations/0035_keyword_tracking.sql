set local role app_owner;
-- 0035: keyword rank tracking (overnight item 10), dormant. The keywords a workspace tracks, and one stored
-- rank per keyword and ISO week. Same pattern as 0032: row security by workspace, ranks append-only, a
-- keyword is switched off with `active`, never deleted, so its history stays. position is the 1-based place
-- of the site in the checked results; null means the site was not found in them (not the same as no row,
-- which means no check happened). `source` says where the number came from (fake data in tests and dry
-- runs, a real provider later). No provider is wired and nothing is scheduled by this migration.

create table tracked_keywords (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces (id),
  keyword text not null check (char_length(btrim(keyword)) between 2 and 200),
  lang text not null check (lang in ('ar', 'en')),
  country text not null check (country ~ '^[A-Z]{2}$'),
  domain text not null check (domain ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$' and char_length(domain) <= 253),
  active boolean not null default true,
  created_by uuid references users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_id, id)
);
create index tracked_keywords_ws_idx on tracked_keywords (workspace_id, active, created_at);

create table keyword_ranks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  keyword_id uuid not null,
  week text not null check (week ~ '^[0-9]{4}-W(0[1-9]|[1-4][0-9]|5[0-3])$'),
  position int check (position is null or position between 1 and 1000),
  source text not null check (source in ('fake', 'provider')),
  created_at timestamptz not null default now(),
  foreign key (workspace_id, keyword_id) references tracked_keywords (workspace_id, id),
  unique (workspace_id, keyword_id, week)
);
create index keyword_ranks_keyword_idx on keyword_ranks (workspace_id, keyword_id, week desc);

create function keyword_ranks_append_only() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'keyword_ranks is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;
create trigger keyword_ranks_no_update before update or delete on keyword_ranks
  for each row execute function keyword_ranks_append_only();
create trigger keyword_ranks_no_truncate before truncate on keyword_ranks
  for each statement execute function keyword_ranks_append_only();

alter table tracked_keywords enable row level security;
alter table tracked_keywords force row level security;
create policy tracked_keywords_select on tracked_keywords for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy tracked_keywords_insert on tracked_keywords for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy tracked_keywords_update on tracked_keywords for update to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid)
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
revoke all on tracked_keywords from public;
revoke all on tracked_keywords from app_user;
grant select, insert on tracked_keywords to app_user;
grant update (active, updated_at) on tracked_keywords to app_user;

alter table keyword_ranks enable row level security;
alter table keyword_ranks force row level security;
create policy keyword_ranks_select on keyword_ranks for select to app_user
  using (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
create policy keyword_ranks_insert on keyword_ranks for insert to app_user
  with check (workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid);
revoke all on keyword_ranks from public;
revoke all on keyword_ranks from app_user;
grant select, insert on keyword_ranks to app_user;
