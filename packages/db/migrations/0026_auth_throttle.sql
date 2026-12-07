set local role app_owner;
-- 0026: X02b. Login, signup and password-reset throttling moves from process memory to Postgres, so
-- the limit survives a restart and holds across app instances. Same rules as 0008: app_user has no
-- direct access to the table; it calls SECURITY DEFINER functions with a fixed search_path,
-- schema-qualified names, EXECUTE for app_user only. Keys are keyed hashes made by the app (never a
-- raw email or IP). Nothing is deleted: a reset zeroes the counter. Old rows are not deleted here (cleanup is a separate reviewed job).
-- The caller passes its clock as p_now (the same clock the lock decision uses elsewhere in the auth
-- service), so tests can move time. The count and the lock are decided in one locked row, so
-- parallel requests cannot dodge the limit.

create table auth_throttle (
  key text primary key,
  failures integer not null check (failures >= 0),
  window_start timestamptz not null,
  locked_until timestamptz not null default 'epoch'
);
alter table auth_throttle enable row level security;
alter table auth_throttle force row level security;
create policy owner_all on auth_throttle to app_owner using (true) with check (true);
revoke all on auth_throttle from app_user;

create function auth_throttle_check(p_key text, p_now timestamptz)
  returns integer
  language plpgsql stable security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_until timestamptz;
  begin
    if p_key is null or length(p_key) < 1 or length(p_key) > 200 or p_now is null then
      raise exception 'invalid throttle call' using errcode = '22023';
    end if;
    select locked_until into v_until from public.auth_throttle where key = p_key;
    if v_until is null or v_until <= p_now then
      return 0;
    end if;
    return ceil(extract(epoch from (v_until - p_now)))::integer;
  end
  $$;

create function auth_throttle_fail(
  p_key text, p_now timestamptz, p_max integer, p_window_seconds integer,
  p_base_lock_seconds integer, p_max_lock_seconds integer)
  returns table (failures integer, retry_after_seconds integer, just_locked boolean)
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    r public.auth_throttle%rowtype;
    v_extra integer;
    v_lock bigint;
    v_was_locked boolean;
    v_just boolean := false;
  begin
    if p_key is null or length(p_key) < 1 or length(p_key) > 200 or p_now is null
       or p_max is null or p_max < 1 or p_max > 100000
       or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 604800
       or p_base_lock_seconds is null or p_base_lock_seconds < 1 or p_base_lock_seconds > 86400
       or p_max_lock_seconds is null or p_max_lock_seconds < p_base_lock_seconds
       or p_max_lock_seconds > 604800 then
      raise exception 'invalid throttle call' using errcode = '22023';
    end if;
    insert into public.auth_throttle (key, failures, window_start)
      values (p_key, 0, p_now)
      on conflict (key) do nothing;
    select * into r from public.auth_throttle where key = p_key for update;
    if p_now - r.window_start > make_interval(secs => p_window_seconds) then
      r.failures := 0;
      r.window_start := p_now;
      r.locked_until := 'epoch';
    end if;
    v_was_locked := r.locked_until > p_now;
    r.failures := r.failures + 1;
    if r.failures >= p_max then
      v_extra := r.failures - p_max;
      v_lock := least(p_base_lock_seconds::bigint * (1::bigint << least(v_extra, 30)),
                      p_max_lock_seconds::bigint);
      r.locked_until := p_now + make_interval(secs => v_lock);
      v_just := (not v_was_locked) and v_extra = 0;
    end if;
    update public.auth_throttle t
      set failures = r.failures, window_start = r.window_start, locked_until = r.locked_until
      where t.key = p_key;
    return query select
      r.failures,
      case when r.locked_until > p_now
           then ceil(extract(epoch from (r.locked_until - p_now)))::integer else 0 end,
      v_just;
  end
  $$;

create function auth_throttle_reset(p_key text)
  returns void
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  begin
    if p_key is null or length(p_key) < 1 or length(p_key) > 200 then
      raise exception 'invalid throttle call' using errcode = '22023';
    end if;
    update public.auth_throttle
      set failures = 0, window_start = clock_timestamp(), locked_until = 'epoch'
      where key = p_key;
  end
  $$;

revoke all on function auth_throttle_check(text, timestamptz) from public;
revoke all on function auth_throttle_fail(text, timestamptz, integer, integer, integer, integer) from public;
revoke all on function auth_throttle_reset(text) from public;
grant execute on function auth_throttle_check(text, timestamptz) to app_user;
grant execute on function auth_throttle_fail(text, timestamptz, integer, integer, integer, integer) to app_user;
grant execute on function auth_throttle_reset(text) to app_user;
