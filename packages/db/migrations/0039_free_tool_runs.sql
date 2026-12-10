set local role app_owner;
-- 0039: US-1.5 free public AI-readiness tool. One shared, non-tenant table that caches the result
-- of a visitor's single-page check. No existing table, column, policy, trigger or index changes.
-- The table holds no user data and no IP: the visitor's URL, a hash of it for the cache lookup,
-- and the computed result. Row security is enabled and forced like everywhere else; the policy is
-- intentionally open to the app role because there is no tenant column to scope by. The rate
-- limiter is the only place a client IP touches the database.

create table free_tool_runs (
  id uuid primary key default gen_random_uuid(),
  tool text not null check (tool in ('ai_readiness')),
  url_hash text not null check (char_length(url_hash) = 64),
  url text not null check (char_length(url) between 8 and 2048),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  created_at timestamp with time zone not null default now()
);

-- The cache lookup: the newest run for one URL hash.
create index free_tool_runs_tool_url_hash_idx on free_tool_runs (tool, url_hash, created_at desc);

alter table free_tool_runs enable row level security;
alter table free_tool_runs force row level security;
create policy free_tool_runs_select on free_tool_runs for select to app_user using (true);
create policy free_tool_runs_insert on free_tool_runs for insert to app_user with check (true);
revoke all on free_tool_runs from public;
revoke all on free_tool_runs from app_user;
grant select, insert on free_tool_runs to app_user;
