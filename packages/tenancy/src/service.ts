import { randomUUID } from "node:crypto";
import { generateToken, hashToken, looksLikeToken } from "@seo-geo/auth";
import type pg from "pg";
import { TenantError } from "./errors.ts";
import type { InviteMailer } from "./mailer.ts";
import { isInvitableRole, isRole, type Role } from "./roles.ts";
import { isUuid, setWorkspace, withMember, withUser } from "./tenant.ts";

export interface TenancyConfig {
  /** TO VERIFY with the product owner. */
  inviteTtlSeconds: number;
  /** Locale used for invite mail when the invitee has no account yet. TO VERIFY. */
  inviteLocale: "ar" | "en";
}

export const defaultTenancyConfig: TenancyConfig = {
  inviteTtlSeconds: 7 * 24 * 3600,
  inviteLocale: "ar",
};

export interface TenancyDeps {
  pool: pg.Pool;
  mailer: InviteMailer;
  config?: Partial<TenancyConfig>;
  now?: () => Date;
}

export interface WorkspaceSummary {
  id: string;
  name: string;
  slug: string;
  role: Role;
}
export interface MemberSummary {
  userId: string;
  role: Role;
  joinedAt: Date;
}
export interface NamedMemberSummary extends MemberSummary {
  displayName: string | null;
}
export interface InviteSummary {
  id: string;
  email: string;
  role: string;
  expiresAt: Date;
  createdAt: Date;
}

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
// Slugs that could clash with app routes. The list is a starting point, TO VERIFY with the routes.
const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "www",
  "auth",
  "login",
  "signup",
  "settings",
  "static",
  "invite",
  "verify",
  "reset",
]);
const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,63}$/;

function pgCode(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error
    ? String(error.code)
    : undefined;
}

export class WorkspaceService {
  private readonly config: TenancyConfig;
  private readonly now: () => Date;

  constructor(private readonly deps: TenancyDeps) {
    this.config = { ...defaultTenancyConfig, ...deps.config };
    this.now = deps.now ?? ((): Date => new Date());
  }

  private async audit(
    client: pg.PoolClient,
    workspaceId: string,
    actor: string,
    action: string,
    targetType: string,
    targetId: string,
    meta: Record<string, unknown> = {},
  ): Promise<void> {
    await client.query(
      "insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta) values ($1, $2, $3, $4, $5, $6)",
      [workspaceId, actor, action, targetType, targetId, JSON.stringify(meta)],
    );
  }

  async createWorkspace(
    userId: string,
    input: { name: unknown; slug: unknown },
  ): Promise<{ id: string }> {
    const name = typeof input.name === "string" ? input.name.trim() : "";
    if (name.length < 1 || name.length > 100) throw new TenantError("validation", "name");
    const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
    if (!SLUG.test(slug) || slug.includes("--") || RESERVED_SLUGS.has(slug)) {
      throw new TenantError("validation", "slug");
    }
    return withUser(this.deps.pool, userId, async (client) => {
      const user = await client.query<{ email_verified_at: Date | null; is_disabled: boolean }>(
        "select email_verified_at, is_disabled from auth_find_user_by_id($1)",
        [userId],
      );
      const u = user.rows[0];
      if (u === undefined || u.is_disabled) throw new TenantError("forbidden");
      if (u.email_verified_at === null) throw new TenantError("email_not_verified");
      // The app supplies the id and the insert has no RETURNING: under RLS the new row is not
      // visible yet (no membership), so RETURNING would fail.
      const id = randomUUID();
      try {
        await client.query(
          "insert into workspaces (id, name, slug, created_by) values ($1, $2, $3, $4)",
          [id, name, slug, userId],
        );
      } catch (error) {
        if (pgCode(error) === "23505") throw new TenantError("slug_taken", "slug");
        throw error;
      }
      await setWorkspace(client, id);
      await client.query(
        "insert into memberships (workspace_id, user_id, role) values ($1, $2, 'owner')",
        [id, userId],
      );
      await this.audit(client, id, userId, "workspace.create", "workspace", id);
      return { id };
    });
  }

  async listWorkspaces(userId: string): Promise<WorkspaceSummary[]> {
    return withUser(this.deps.pool, userId, async (client) => {
      const res = await client.query<{ id: string; name: string; slug: string; role: string }>(
        `select w.id, w.name, w.slug, m.role from memberships m join workspaces w on w.id = m.workspace_id
         where m.user_id = $1 order by w.name, w.id`,
        [userId],
      );
      return res.rows.flatMap((r) =>
        isRole(r.role) ? [{ id: r.id, name: r.name, slug: r.slug, role: r.role }] : [],
      );
    });
  }

  async listMembers(userId: string, workspaceId: string): Promise<MemberSummary[]> {
    return withMember(this.deps.pool, userId, workspaceId, "viewer", async (client) => {
      const res = await client.query<{ user_id: string; role: string; created_at: Date }>(
        "select user_id, role, created_at from memberships where workspace_id = $1 order by created_at, user_id",
        [workspaceId],
      );
      return res.rows.flatMap((r) =>
        isRole(r.role) ? [{ userId: r.user_id, role: r.role, joinedAt: r.created_at }] : [],
      );
    });
  }

  /**
   * Members with their display names (no email). Any member may read it. The name lookup checks
   * membership again inside the database function, so it does not rely on this guard alone.
   */
  async listMembersNamed(userId: string, workspaceId: string): Promise<NamedMemberSummary[]> {
    return withMember(this.deps.pool, userId, workspaceId, "viewer", async (client) => {
      const res = await client.query<{
        user_id: string;
        display_name: string | null;
        role: string;
        created_at: Date;
      }>(
        `select n.user_id, n.display_name, m.role, m.created_at
           from workspace_member_names($1) n
           join memberships m on m.workspace_id = $1 and m.user_id = n.user_id
          order by m.created_at, m.user_id`,
        [workspaceId],
      );
      return res.rows.flatMap((r) =>
        isRole(r.role)
          ? [
              {
                userId: r.user_id,
                displayName: r.display_name,
                role: r.role,
                joinedAt: r.created_at,
              },
            ]
          : [],
      );
    });
  }

  async changeRole(
    actorId: string,
    workspaceId: string,
    targetUserId: string,
    newRole: unknown,
  ): Promise<void> {
    if (!isRole(newRole)) throw new TenantError("validation", "role");
    if (!isUuid(targetUserId)) throw new TenantError("forbidden");
    await withMember(this.deps.pool, actorId, workspaceId, "admin", async (client) => {
      let count: number | null;
      try {
        const res = await client.query(
          "update memberships set role = $3 where workspace_id = $1 and user_id = $2",
          [workspaceId, targetUserId, newRole],
        );
        count = res.rowCount;
      } catch (error) {
        const code = pgCode(error);
        if (code === "23514") throw new TenantError("last_owner");
        if (code === "42501") throw new TenantError("forbidden");
        throw error;
      }
      // Zero rows: no such member, or the policy hid it (an admin touching an owner).
      if (count !== 1) throw new TenantError("forbidden");
      await this.audit(client, workspaceId, actorId, "member.role_change", "user", targetUserId, {
        role: newRole,
      });
    });
  }

  /** Removes a member, or leaves the workspace when target is the actor. */
  async removeMember(actorId: string, workspaceId: string, targetUserId: string): Promise<void> {
    if (!isUuid(targetUserId)) throw new TenantError("forbidden");
    const self = actorId === targetUserId;
    await withMember(
      this.deps.pool,
      actorId,
      workspaceId,
      self ? "viewer" : "admin",
      async (client) => {
        let count: number | null;
        try {
          const res = await client.query(
            "delete from memberships where workspace_id = $1 and user_id = $2",
            [workspaceId, targetUserId],
          );
          count = res.rowCount;
        } catch (error) {
          if (pgCode(error) === "23514") throw new TenantError("last_owner");
          throw error;
        }
        if (count !== 1) throw new TenantError("forbidden");
        await this.audit(
          client,
          workspaceId,
          actorId,
          self ? "member.leave" : "member.remove",
          "user",
          targetUserId,
        );
      },
    );
  }

  async inviteMember(
    actorId: string,
    workspaceId: string,
    input: { email: unknown; role: unknown; message?: string },
  ): Promise<{ inviteId: string; mailed: boolean }> {
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    if (email.length > 254 || !EMAIL.test(email)) throw new TenantError("validation", "email");
    if (!isInvitableRole(input.role)) throw new TenantError("validation", "role");
    const role = input.role;
    const token = generateToken();
    const expiresAt = new Date(this.now().getTime() + this.config.inviteTtlSeconds * 1000);
    const made = await withMember(this.deps.pool, actorId, workspaceId, "admin", async (client) => {
      let inviteId: string;
      try {
        const res = await client.query<{ id: string }>(
          "select workspace_invite_create($1, $2, $3, $4, $5) as id",
          [workspaceId, email, role, hashToken(token), expiresAt],
        );
        inviteId = res.rows[0]?.id ?? "";
      } catch (error) {
        const code = pgCode(error);
        if (code === "42501") throw new TenantError("forbidden");
        if (code === "23505") throw new TenantError("already_member", "email");
        if (code === "54000") throw new TenantError("too_many_invites");
        if (code === "22023") throw new TenantError("validation", "role");
        throw error;
      }
      const ws = await client.query<{ name: string }>("select name from workspaces where id = $1", [
        workspaceId,
      ]);
      const actor = await client.query<{ email: string; display_name: string | null }>(
        "select email, display_name from auth_find_user_by_id($1)",
        [actorId],
      );
      await this.audit(client, workspaceId, actorId, "member.invite", "invite", inviteId, { role });
      return { inviteId, workspaceName: ws.rows[0]?.name ?? "", actor: actor.rows[0] };
    });
    let mailed = true;
    try {
      await this.deps.mailer.sendInvite({
        to: email,
        locale: this.config.inviteLocale,
        token,
        workspaceName: made.workspaceName,
        role,
        inviterName: made.actor?.display_name ?? made.actor?.email ?? "",
        inviterEmail: made.actor?.email ?? "",
        date: this.now(),
        ...(input.message === undefined ? {} : { message: input.message }),
      });
    } catch {
      mailed = false;
    }
    return { inviteId: made.inviteId, mailed };
  }

  async listInvites(actorId: string, workspaceId: string): Promise<InviteSummary[]> {
    return withMember(this.deps.pool, actorId, workspaceId, "admin", async (client) => {
      const res = await client.query<{
        id: string;
        email: string;
        role: string;
        expires_at: Date;
        created_at: Date;
      }>("select id, email, role, expires_at, created_at from workspace_invite_list($1)", [
        workspaceId,
      ]);
      return res.rows.map((r) => ({
        id: r.id,
        email: r.email,
        role: r.role,
        expiresAt: r.expires_at,
        createdAt: r.created_at,
      }));
    });
  }

  async revokeInvite(actorId: string, workspaceId: string, inviteId: string): Promise<void> {
    if (!isUuid(inviteId)) throw new TenantError("forbidden");
    await withMember(this.deps.pool, actorId, workspaceId, "admin", async (client) => {
      const res = await client.query<{ ok: boolean }>(
        "select workspace_invite_revoke($1, $2) as ok",
        [workspaceId, inviteId],
      );
      if (res.rows[0]?.ok !== true) throw new TenantError("forbidden");
      await this.audit(client, workspaceId, actorId, "member.invite_revoke", "invite", inviteId);
    });
  }

  /** Every failure (bad, used, expired, wrong account, unverified account) is the same error. */
  async acceptInvite(userId: string, token: unknown): Promise<{ workspaceId: string; role: Role }> {
    if (!looksLikeToken(token)) throw new TenantError("invalid_invite");
    return withUser(this.deps.pool, userId, async (client) => {
      const res = await client.query<{ workspace_id: string; role: string }>(
        "select workspace_id, role from workspace_invite_accept($1)",
        [hashToken(token)],
      );
      const row = res.rows[0];
      if (row === undefined || !isRole(row.role)) throw new TenantError("invalid_invite");
      await setWorkspace(client, row.workspace_id);
      await this.audit(client, row.workspace_id, userId, "member.join", "user", userId, {
        role: row.role,
      });
      return { workspaceId: row.workspace_id, role: row.role };
    });
  }
}
