set local role app_owner;
-- 0034: MFA (TOTP) storage, overnight item 7. Two tables with no direct access for app_user (ADR-004):
-- every read and write goes through the SECURITY DEFINER functions below. Nothing is deleted: turning MFA
-- off sets removed_at and marks the recovery codes used, so history stays and the migration lint is happy.
-- The TOTP secret is stored only as ciphertext (AES-256-GCM from the field keyring, made by the app).
-- Recovery codes are stored only as SHA-256 hashes. last_counter is the replay guard (highest accepted
-- time step); the update that moves it is one conditional statement, so two parallel requests with the same
-- code cannot both pass. Failure counting and locking live in the same row.

create table user_mfa (
  user_id uuid primary key references users (id) on delete cascade,
  secret_enc text not null,
  enabled_at timestamptz,
  removed_at timestamptz,
  last_counter bigint not null default -1,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now()
);

create table mfa_recovery_codes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users (id) on delete cascade,
  code_hash text not null,
  used_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, code_hash)
);

alter table user_mfa enable row level security;
alter table user_mfa force row level security;
alter table mfa_recovery_codes enable row level security;
alter table mfa_recovery_codes force row level security;
create policy owner_all on user_mfa to app_owner using (true) with check (true);
create policy owner_all on mfa_recovery_codes to app_owner using (true) with check (true);
revoke all on user_mfa, mfa_recovery_codes from public;
revoke all on user_mfa, mfa_recovery_codes from app_user;

create function auth_mfa_get(p_user_id uuid)
  returns table (secret_enc text, enabled_at timestamptz, last_counter bigint, failed_attempts integer, locked_until timestamptz)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select m.secret_enc, m.enabled_at, m.last_counter, m.failed_attempts, m.locked_until
    from public.user_mfa m where m.user_id = p_user_id and m.removed_at is null
  $$;

-- Starts (or restarts) enrollment. Refused (false) while MFA is on for the user.
create function auth_mfa_put_pending(p_user_id uuid, p_secret_enc text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with r as (
      insert into public.user_mfa as m (user_id, secret_enc)
      values (p_user_id, p_secret_enc)
      on conflict (user_id) do update
        set secret_enc = excluded.secret_enc, enabled_at = null, removed_at = null,
            last_counter = -1, failed_attempts = 0, locked_until = null, created_at = now()
        where m.enabled_at is null or m.removed_at is not null
      returning 1
    )
    select exists (select 1 from r)
  $$;

create function auth_mfa_enable(p_user_id uuid, p_counter bigint, p_hashes text[], p_at timestamptz)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with u as (
      update public.user_mfa set enabled_at = p_at, last_counter = p_counter,
             failed_attempts = 0, locked_until = null
      where user_id = p_user_id and enabled_at is null and removed_at is null
      returning user_id
    ), old as (
      update public.mfa_recovery_codes set used_at = now()
      where user_id = p_user_id and used_at is null and exists (select 1 from u)
      returning 1
    ), ins as (
      insert into public.mfa_recovery_codes (user_id, code_hash)
      select u.user_id, h from u, unnest(p_hashes) as h
      returning 1
    )
    select exists (select 1 from u)
  $$;

create function auth_mfa_advance_counter(p_user_id uuid, p_counter bigint)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with u as (
      update public.user_mfa set last_counter = p_counter
      where user_id = p_user_id and enabled_at is not null and removed_at is null
        and last_counter < p_counter
      returning 1
    )
    select exists (select 1 from u)
  $$;

create function auth_mfa_record_failure(p_user_id uuid, p_max integer, p_lock_until timestamptz)
  returns table (failed_attempts integer, locked_until timestamptz)
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    update public.user_mfa m set
      failed_attempts = case when m.failed_attempts + 1 >= p_max then 0 else m.failed_attempts + 1 end,
      locked_until = case when m.failed_attempts + 1 >= p_max then p_lock_until else m.locked_until end
    where m.user_id = p_user_id and m.removed_at is null
    returning m.failed_attempts, m.locked_until
  $$;

create function auth_mfa_clear_failures(p_user_id uuid)
  returns void
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    update public.user_mfa set failed_attempts = 0, locked_until = null
    where user_id = p_user_id and removed_at is null
  $$;

-- Single use: the conditional update is the lock. Only for a user whose MFA is on.
create function auth_mfa_consume_recovery(p_user_id uuid, p_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with u as (
      update public.mfa_recovery_codes c set used_at = now()
      where c.user_id = p_user_id and c.code_hash = p_hash and c.used_at is null
        and exists (select 1 from public.user_mfa m
                    where m.user_id = p_user_id and m.enabled_at is not null and m.removed_at is null)
      returning 1
    )
    select exists (select 1 from u)
  $$;

create function auth_mfa_replace_recovery(p_user_id uuid, p_hashes text[])
  returns void
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with active as (
      select 1 from public.user_mfa where user_id = p_user_id and enabled_at is not null and removed_at is null
    ), old as (
      update public.mfa_recovery_codes set used_at = now()
      where user_id = p_user_id and used_at is null and exists (select 1 from active)
      returning 1
    )
    insert into public.mfa_recovery_codes (user_id, code_hash)
    select p_user_id, h from unnest(p_hashes) as h where exists (select 1 from active)
  $$;

create function auth_mfa_count_recovery(p_user_id uuid)
  returns integer
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select count(*)::integer from public.mfa_recovery_codes c
    where c.user_id = p_user_id and c.used_at is null
      and exists (select 1 from public.user_mfa m
                  where m.user_id = p_user_id and m.enabled_at is not null and m.removed_at is null)
  $$;

create function auth_mfa_remove(p_user_id uuid)
  returns void
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with u as (
      update public.user_mfa set removed_at = now()
      where user_id = p_user_id and removed_at is null
      returning 1
    )
    update public.mfa_recovery_codes set used_at = now()
    where user_id = p_user_id and used_at is null
  $$;

revoke all on function
  auth_mfa_get(uuid), auth_mfa_put_pending(uuid, text), auth_mfa_enable(uuid, bigint, text[], timestamptz),
  auth_mfa_advance_counter(uuid, bigint), auth_mfa_record_failure(uuid, integer, timestamptz),
  auth_mfa_clear_failures(uuid), auth_mfa_consume_recovery(uuid, text), auth_mfa_replace_recovery(uuid, text[]),
  auth_mfa_count_recovery(uuid), auth_mfa_remove(uuid)
  from public;
grant execute on function
  auth_mfa_get(uuid), auth_mfa_put_pending(uuid, text), auth_mfa_enable(uuid, bigint, text[], timestamptz),
  auth_mfa_advance_counter(uuid, bigint), auth_mfa_record_failure(uuid, integer, timestamptz),
  auth_mfa_clear_failures(uuid), auth_mfa_consume_recovery(uuid, text), auth_mfa_replace_recovery(uuid, text[]),
  auth_mfa_count_recovery(uuid), auth_mfa_remove(uuid)
  to app_user;
