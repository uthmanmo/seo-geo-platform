set local role app_owner;
-- T0.6: workspace roles enforced in the database, invites, last-owner protection.
-- Forward-only. Role checks live here as a second wall: application code (requireMember) is the
-- first, RLS plus these functions are the second.

-- Definer functions run as app_owner. FORCE ROW LEVEL SECURITY applies to the owner too, so it
-- needs explicit policies on the two tenancy tables. app_user cannot use them.
create policy owner_all on memberships to app_owner using (true) with check (true);
create policy owner_all on workspaces to app_owner using (true) with check (true);

-- Role of the current user in the current workspace (both from transaction-local settings).
-- No arguments, so it cannot be used to look up anyone else.
create function current_member_role() returns text
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select m.role from public.memberships m
    where m.workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
      and m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
  $$;

-- True only for the creator of a workspace that has no members yet (the first owner row).
create function can_bootstrap_owner(p_workspace_id uuid) returns boolean
  language sql stable security definer
  set search_path = pg_catalog, public
  as $$
    select exists (
      select 1 from public.workspaces w
      where w.id = p_workspace_id
        and w.created_by = nullif(current_setting('app.user_id', true), '')::uuid
    ) and not exists (
      select 1 from public.memberships m where m.workspace_id = p_workspace_id
    )
  $$;

-- memberships: replace the three weak write policies. Only owner/admin manage members, an admin
-- cannot touch or create owners, anyone may leave. Rows are only created by bootstrap (first
-- owner) or by workspace_invite_accept.
drop policy memberships_insert on memberships;
drop policy memberships_update on memberships;
drop policy memberships_delete on memberships;

create policy memberships_insert on memberships for insert to app_user
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and user_id = nullif(current_setting('app.user_id', true), '')::uuid
    and role = 'owner'
    and can_bootstrap_owner(workspace_id)
  );
create policy memberships_update on memberships for update to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (current_member_role() = 'owner' or (current_member_role() = 'admin' and role <> 'owner'))
  )
  with check (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (current_member_role() = 'owner' or (current_member_role() = 'admin' and role <> 'owner'))
  );
create policy memberships_delete on memberships for delete to app_user
  using (
    workspace_id = nullif(current_setting('app.workspace_id', true), '')::uuid
    and (
      user_id = nullif(current_setting('app.user_id', true), '')::uuid
      or current_member_role() = 'owner'
      or (current_member_role() = 'admin' and role <> 'owner')
    )
  );

-- Only the role column can change.
revoke update on memberships from app_user;
grant update (role) on memberships to app_user;

-- A workspace always keeps one owner. The workspace row is locked first so two owners cannot
-- demote or remove each other at the same time.
create function memberships_keep_owner() returns trigger
  language plpgsql security definer
  set search_path = pg_catalog, public
  as $$
  begin
    if old.role = 'owner'
       and (tg_op = 'DELETE' or new.role <> 'owner')
       and exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
      perform 1 from public.workspaces w where w.id = old.workspace_id for update;
      if not exists (
        select 1 from public.memberships m
        where m.workspace_id = old.workspace_id and m.role = 'owner' and m.user_id <> old.user_id
      ) then
        raise exception 'a workspace must keep at least one owner' using errcode = '23514';
      end if;
    end if;
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end
  $$;
create trigger memberships_keep_owner before update of role or delete on memberships
  for each row execute function memberships_keep_owner();

-- Invites are created, listed, revoked and accepted only through these functions. The generic
-- token function can no longer mint them.
create or replace function auth_create_email_token(
  p_user_id uuid, p_email citext, p_purpose text, p_token_hash text,
  p_workspace_id uuid, p_role text, p_expires_at timestamptz
) returns uuid
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare v_id uuid;
  begin
    if p_purpose = 'invite' then
      raise exception 'invites are created with workspace_invite_create' using errcode = '42501';
    end if;
    insert into public.email_tokens (user_id, email, purpose, token_hash, workspace_id, role, expires_at)
    values (p_user_id, p_email, p_purpose, p_token_hash, p_workspace_id, p_role, p_expires_at)
    returning id into v_id;
    return v_id;
  end
  $$;

-- The generic consume function must not accept invite tokens either (no email check there).
create or replace function auth_consume_email_token(p_token_hash text, p_purpose text)
  returns table (user_id uuid, email citext, workspace_id uuid, role text)
  language sql volatile security definer
  set search_path = pg_catalog, public
  as $$
    update public.email_tokens t set used_at = now()
    where t.token_hash = p_token_hash and t.purpose = p_purpose and p_purpose <> 'invite'
      and t.used_at is null and t.expires_at > now()
    returning t.user_id, t.email, t.workspace_id, t.role
  $$;

-- Pending invite cap per workspace is TO VERIFY with the product owner.
create function workspace_invite_create(
  p_workspace_id uuid, p_email citext, p_role text, p_token_hash text, p_expires_at timestamptz
) returns uuid
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
    v_caller text;
    v_id uuid;
  begin
    select m.role into v_caller from public.memberships m
      where m.workspace_id = p_workspace_id and m.user_id = v_user;
    if v_caller is null or v_caller not in ('owner', 'admin') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if p_role not in ('admin', 'member', 'viewer') then
      raise exception 'invalid invite role' using errcode = '22023';
    end if;
    if p_role = 'admin' and v_caller <> 'owner' then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if exists (
      select 1 from public.users u join public.memberships m on m.user_id = u.id
      where u.email = p_email and m.workspace_id = p_workspace_id
    ) then
      raise exception 'already a member' using errcode = '23505';
    end if;
    update public.email_tokens t set used_at = now()
      where t.purpose = 'invite' and t.workspace_id = p_workspace_id and t.email = p_email
        and t.used_at is null;
    if (select count(*) from public.email_tokens t
        where t.purpose = 'invite' and t.workspace_id = p_workspace_id
          and t.used_at is null and t.expires_at > now()) >= 50 then
      raise exception 'too many pending invites' using errcode = '54000';
    end if;
    insert into public.email_tokens (user_id, email, purpose, token_hash, workspace_id, role, expires_at)
    values (null, p_email, 'invite', p_token_hash, p_workspace_id, p_role, p_expires_at)
    returning id into v_id;
    return v_id;
  end
  $$;

create function workspace_invite_list(p_workspace_id uuid)
  returns table (id uuid, email citext, role text, expires_at timestamptz, created_at timestamptz)
  language plpgsql stable security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
    v_caller text;
  begin
    select m.role into v_caller from public.memberships m
      where m.workspace_id = p_workspace_id and m.user_id = v_user;
    if v_caller is null or v_caller not in ('owner', 'admin') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    return query
      select t.id, t.email, t.role, t.expires_at, t.created_at from public.email_tokens t
      where t.purpose = 'invite' and t.workspace_id = p_workspace_id
        and t.used_at is null and t.expires_at > now()
      order by t.created_at desc;
  end
  $$;

create function workspace_invite_revoke(p_workspace_id uuid, p_invite_id uuid) returns boolean
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
    v_caller text;
    v_count integer;
  begin
    select m.role into v_caller from public.memberships m
      where m.workspace_id = p_workspace_id and m.user_id = v_user;
    if v_caller is null or v_caller not in ('owner', 'admin') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    update public.email_tokens t set used_at = now()
      where t.id = p_invite_id and t.purpose = 'invite' and t.workspace_id = p_workspace_id
        and t.used_at is null
        and (v_caller = 'owner' or t.role <> 'admin');
    get diagnostics v_count = row_count;
    return v_count = 1;
  end
  $$;

-- Accepting needs a verified, enabled account whose address matches the invite. A token held by
-- someone else is not consumed. An existing membership keeps its role (no silent downgrade).
create function workspace_invite_accept(p_token_hash text)
  returns table (workspace_id uuid, role text)
  language plpgsql volatile security definer
  set search_path = pg_catalog, public
  as $$
  declare
    v_user uuid := nullif(current_setting('app.user_id', true), '')::uuid;
    v_email citext;
    v_tok record;
  begin
    if v_user is null then return; end if;
    select u.email into v_email from public.users u
      where u.id = v_user and u.email_verified_at is not null and not u.is_disabled;
    if v_email is null then return; end if;
    select t.id, t.workspace_id as ws, t.role as r into v_tok from public.email_tokens t
      where t.token_hash = p_token_hash and t.purpose = 'invite' and t.used_at is null
        and t.expires_at > now() and t.email = v_email
      for update;
    if v_tok.id is null then return; end if;
    update public.email_tokens t set used_at = now() where t.id = v_tok.id;
    insert into public.memberships as m (workspace_id, user_id, role)
      values (v_tok.ws, v_user, v_tok.r)
      on conflict on constraint memberships_pkey do nothing;
    return query
      select m.workspace_id, m.role from public.memberships m
      where m.workspace_id = v_tok.ws and m.user_id = v_user;
  end
  $$;

revoke all on function
  current_member_role(),
  can_bootstrap_owner(uuid),
  memberships_keep_owner(),
  workspace_invite_create(uuid, citext, text, text, timestamptz),
  workspace_invite_list(uuid),
  workspace_invite_revoke(uuid, uuid),
  workspace_invite_accept(text)
  from public;
grant execute on function
  current_member_role(),
  can_bootstrap_owner(uuid),
  memberships_keep_owner(),
  workspace_invite_create(uuid, citext, text, text, timestamptz),
  workspace_invite_list(uuid),
  workspace_invite_revoke(uuid, uuid),
  workspace_invite_accept(text)
  to app_user;
