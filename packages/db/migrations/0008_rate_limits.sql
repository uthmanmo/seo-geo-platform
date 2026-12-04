set local role app_owner;
-- 0008: shared rate limit counters (T0.12). One fixed-window counter per key, kept in Postgres so
-- every app instance sees the same count. app_user has no direct access; it calls one SECURITY
-- DEFINER function. Same rules as 0002: fixed search_path, schema-qualified, EXECUTE for app_user only.
-- Old rows are not deleted here: a keyed counter is tiny and cleanup is a separate, reviewed job.

create table rate_limits (
  key text primary key,
  window_start timestamptz not null,
  hits integer not null check (hits >= 0)
);
alter table rate_limits enable row level security;
alter table rate_limits force row level security;
create policy owner_all on rate_limits to app_owner using (true) with check (true);
revoke all on rate_limits from app_user;

-- Counts one hit for p_key and says whether it is within p_max for the current window. A window
-- that has run out starts again at 1. Hits over the limit still count but never extend the window,
-- so a blocked caller is let in again exactly when the window ends.
create function rate_limit_hit(p_key text, p_window_seconds integer, p_max integer)
  returns table (allowed boolean, retry_after_seconds integer)
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_now timestamptz := clock_timestamp();
    v_hits integer;
    v_start timestamptz;
  begin
    if p_key is null or length(p_key) < 1 or length(p_key) > 200
       or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400
       or p_max is null or p_max < 1 or p_max > 100000 then
      raise exception 'invalid rate limit call' using errcode = '22023';
    end if;
    insert into public.rate_limits as r (key, window_start, hits)
      values (p_key, v_now, 1)
      on conflict (key) do update
        set window_start = case
              when r.window_start + make_interval(secs => p_window_seconds) <= v_now then v_now
              else r.window_start end,
            hits = case
              when r.window_start + make_interval(secs => p_window_seconds) <= v_now then 1
              else r.hits + 1 end
      returning r.hits, r.window_start into v_hits, v_start;
    return query select
      v_hits <= p_max,
      greatest(1, ceil(extract(epoch from (v_start + make_interval(secs => p_window_seconds) - v_now)))::integer);
  end
  $$;

revoke all on function rate_limit_hit(text, integer, integer) from public;
grant execute on function rate_limit_hit(text, integer, integer) to app_user;
