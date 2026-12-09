set local role app_owner;
-- 0030: the plan is stored on the workspace (replaces the plan guess from the monthly grant).
-- A workspace always has a plan: new and existing ones start on 'basic' (no AI checks, so no
-- provider spend) until billing sets another. The three names match packages/config/ai-quota.defaults.json.
-- Only the owner role can change it. app_user could update or insert any column of workspaces, so a
-- member could have upgraded their own plan: its privileges are narrowed to the columns it uses.

alter table workspaces
  add column plan text not null default 'basic' check (plan in ('basic', 'pro', 'agency'));

revoke insert, update on workspaces from app_user;
grant insert (id, name, slug, created_by, created_at, updated_at) on workspaces to app_user;
grant update (name, slug, updated_at) on workspaces to app_user;
