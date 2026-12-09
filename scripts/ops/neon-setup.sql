-- Rasad: one-time database setup for a fresh Neon database. Run it ONCE, as the database's default
-- admin login (the one Neon created with the project), in a SQL client such as psql or the Neon SQL editor.
--
-- What it does: creates the two NOLOGIN roles the migrations assume (same names and attributes as
-- packages/db/migrations/0000_roles_and_schema.sql), two LOGIN roles that sit on top of them, the four
-- extensions the schema needs, and the schema grants the first migration expects.
--
-- NO PASSWORDS IN THIS FILE. After it runs, set each login's password in psql with the \password command
-- (it prompts, so the password never lands in a file or in shell history):
--     \password rasad_app
--     \password rasad_owner
-- Then build the two connection URLs from the host, database name and these passwords. See
-- docs/runbooks/vercel-neon-deploy.md. Safe to run twice.
--
-- UNVERIFIED: never run on a real Neon project. Check the PostgreSQL major version first (the app targets 18).

create extension if not exists citext;
create extension if not exists pg_trgm;
create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'app_owner') then
    create role app_owner nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'app_user') then
    create role app_user nologin nosuperuser nocreatedb nocreaterole nobypassrls;
  end if;
  -- Runtime login (DATABASE_URL). A member of app_user only. It must NOT be a member of app_owner:
  -- /api/readyz returns 503 if it is.
  if not exists (select 1 from pg_roles where rolname = 'rasad_app') then
    create role rasad_app login nosuperuser nocreatedb nocreaterole nobypassrls in role app_user;
  end if;
  -- Owner login (MIGRATE_DATABASE_URL). A member of app_owner so it can SET ROLE app_owner. Release step only.
  if not exists (select 1 from pg_roles where rolname = 'rasad_owner') then
    create role rasad_owner login nosuperuser nocreatedb nocreaterole nobypassrls in role app_owner;
  end if;
end
$$;

-- Same grants as migration 0000, so either admin or rasad_owner can run the first migration.
grant usage, create on schema public to app_owner;
grant usage on schema public to app_user;
