set local role app_owner;
-- 0031: ADR-016 slice A. One row per real answer-engine call: the cost log and the base of the monthly
-- spend cap. Global on purpose (the cap is for the whole platform, not per workspace), so it has no
-- workspace column and no row access for app_user: the app can only append a row and ask for the sum
-- of the current UTC month through a definer function. Append-only. No prompt text, no answer text, no
-- key and no host is stored; est_usd is the estimate, measured_usd is computed from tokens and the
-- configured rates and is null when no rates are set (UNVERIFIED until the owner supplies real prices).

create table engine_call_log (
  id uuid primary key default gen_random_uuid(),
  cost_class text not null check (cost_class in ('standard', 'premium')),
  samples_requested int not null check (samples_requested between 1 and 10),
  samples_returned int not null check (samples_returned between 0 and 10),
  est_usd numeric(12, 6) not null check (est_usd >= 0),
  measured_usd numeric(12, 6) check (measured_usd is null or measured_usd >= 0),
  input_tokens int not null default 0 check (input_tokens >= 0),
  output_tokens int not null default 0 check (output_tokens >= 0),
  search_calls int not null default 0 check (search_calls >= 0),
  outcome text not null check (outcome in ('ok', 'partial', 'failed')),
  error_code text check (error_code is null or char_length(error_code) <= 40),
  created_at timestamptz not null default now()
);
create index engine_call_log_created_idx on engine_call_log (created_at);

create function engine_call_log_append_only() returns trigger
  language plpgsql
  set search_path = pg_catalog, public
  as $$
  begin
    raise exception 'engine_call_log is append-only (%)', tg_op using errcode = 'restrict_violation';
  end
  $$;
create trigger engine_call_log_no_update before update or delete on engine_call_log
  for each row execute function engine_call_log_append_only();
create trigger engine_call_log_no_truncate before truncate on engine_call_log
  for each statement execute function engine_call_log_append_only();

alter table engine_call_log enable row level security;
alter table engine_call_log force row level security;
create policy engine_call_log_insert on engine_call_log for insert to app_user with check (true);
create policy engine_call_log_owner_select on engine_call_log for select to app_owner using (true);

revoke all on engine_call_log from public;
revoke all on engine_call_log from app_user;
grant insert on engine_call_log to app_user;

-- The spend of the current UTC month: the measured cost when there is one, else the estimate.
create function engine_spend_this_month() returns numeric
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select coalesce(sum(coalesce(measured_usd, est_usd)), 0)
    from public.engine_call_log
    where created_at >= date_trunc('month', now() at time zone 'utc') at time zone 'utc'
  $$;
revoke all on function engine_spend_this_month() from public;
grant execute on function engine_spend_this_month() to app_user;
