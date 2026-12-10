set local role app_owner;
-- 0037: pending MFA logins. After a correct password for an MFA user the app stores only the SHA-256 hash of a
-- random token here (the token itself goes to the browser in an HttpOnly cookie). The second step reads it with
-- `peek` (a wrong code leaves it usable until it expires; the MFA lockout in user_mfa limits guessing) and spends
-- it with `consume` once the code passes, which sets used_at so it works exactly once. Rows are never deleted
-- here: used and expired rows stay as history. No direct access for app_user (ADR-004): functions only.

create table mfa_pending_logins (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  user_id uuid not null references users (id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

alter table mfa_pending_logins enable row level security;
alter table mfa_pending_logins force row level security;
create policy owner_all on mfa_pending_logins to app_owner using (true) with check (true);
revoke all on mfa_pending_logins from public;
revoke all on mfa_pending_logins from app_user;

create function auth_mfa_pending_create(p_token_hash text, p_user_id uuid, p_expires_at timestamptz)
  returns void
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    insert into public.mfa_pending_logins (token_hash, user_id, expires_at)
    values (p_token_hash, p_user_id, p_expires_at)
  $$;

-- The user the token belongs to, or no row when it is unknown, used or expired.
create function auth_mfa_pending_peek(p_token_hash text)
  returns table (user_id uuid)
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select p.user_id from public.mfa_pending_logins p
    where p.token_hash = p_token_hash and p.used_at is null and p.expires_at > now()
  $$;

-- True for exactly one caller: the conditional update is the single-use guard.
create function auth_mfa_pending_consume(p_token_hash text)
  returns boolean
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    with u as (
      update public.mfa_pending_logins set used_at = now()
      where token_hash = p_token_hash and used_at is null and expires_at > now()
      returning 1
    )
    select exists (select 1 from u)
  $$;

revoke all on function
  auth_mfa_pending_create(text, uuid, timestamptz), auth_mfa_pending_peek(text), auth_mfa_pending_consume(text)
  from public;
grant execute on function
  auth_mfa_pending_create(text, uuid, timestamptz), auth_mfa_pending_peek(text), auth_mfa_pending_consume(text)
  to app_user;
