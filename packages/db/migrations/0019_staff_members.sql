set local role app_owner;
-- 0019: who is staff (G1). Until now the admin screens were gated by a URL parameter. Staff is now a
-- row in this table, read through one SECURITY DEFINER function. app_user has no access to the
-- table at all: it cannot read the list, add itself or anyone else, change or remove a row. Adding
-- staff is a manual step run as app_owner (docs/runbooks/staff-access.md), never an app action, so a
-- bug or an attacker inside the web app cannot make anyone staff. Same rules as 0002: fixed
-- search_path, schema-qualified names, EXECUTE revoked from public and granted to app_user only.

create table staff_members (
  user_id uuid primary key references users (id) on delete restrict,
  granted_at timestamptz not null default now(),
  note text not null check (char_length(note) between 1 and 200)
);
alter table staff_members enable row level security;
alter table staff_members force row level security;
create policy owner_all on staff_members to app_owner using (true) with check (true);
revoke all on staff_members from app_user;

-- True only for a listed user who is not disabled and has a verified email. Anything else, including
-- an unknown id or null, is false. It answers for one user id and returns no list.
create function auth_is_staff(p_user_id uuid)
  returns boolean
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select exists (
      select 1
      from public.staff_members sm
      join public.users u on u.id = sm.user_id
      where sm.user_id = p_user_id
        and not u.is_disabled
        and u.email_verified_at is not null
    )
  $$;

revoke all on function auth_is_staff(uuid) from public;
grant execute on function auth_is_staff(uuid) to app_user;
