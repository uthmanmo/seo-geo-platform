-- 0006: schema for the pg-boss job queue (T0.8). Created here by the migration role because the
-- owner role has no database-level CREATE. app_owner owns it and installs pg-boss tables into it
-- (packages/jobs installQueues); app_user gets DML only, never DDL.
create schema if not exists pgboss authorization app_owner;
revoke all on schema pgboss from public;
grant usage on schema pgboss to app_user;
alter default privileges for role app_owner in schema pgboss
  grant select, insert, update, delete on tables to app_user;
alter default privileges for role app_owner in schema pgboss
  grant usage, select on sequences to app_user;
alter default privileges for role app_owner in schema pgboss
  grant execute on functions to app_user;
