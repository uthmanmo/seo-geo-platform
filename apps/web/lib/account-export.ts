// X05a: the data export of the signed-in user. Read only: nothing is deleted or changed, except one
// audit row per workspace that says "this member exported their own data".
// Scope (WO-X05, part a): the user's own identity, sessions, memberships, the sites they added, the
// audit runs they started, and the audit events they caused. Nothing about other users: names and
// emails of other members, and their rows, are never selected. The workspace data that is not the
// user's own (credit ledger, findings) is not included in this version, see docs/STATE.md.
import type pg from "pg";
import type { AccountExport } from "@seo-geo/auth";
import { TenantError, withMember, withUser } from "@seo-geo/tenancy";

export interface WorkspaceExport {
  workspaceId: string;
  name: string;
  slug: string;
  role: string;
  memberSince: string;
  sitesAdded: {
    id: string;
    domain: string;
    displayName: string;
    status: string;
    verifiedAt: string | null;
    archivedAt: string | null;
    createdAt: string;
  }[];
  auditRunsStarted: {
    id: string;
    siteId: string;
    status: string;
    pagesFound: number;
    failureCode: string | null;
    createdAt: string;
    finishedAt: string | null;
  }[];
  auditEvents: { action: string; targetType: string | null; targetId: string | null; at: string }[];
}

export interface AccountExportFile {
  format: "rasad-account-export-v1";
  exportedAt: string;
  note: string;
  account: AccountExport;
  workspaces: WorkspaceExport[];
}

const MAX_WORKSPACES = 50;
const MAX_EVENTS = 5000;

const iso = (d: unknown): string | null => (d instanceof Date ? d.toISOString() : null);

export async function buildAccountExport(
  pool: pg.Pool,
  userId: string,
  account: AccountExport,
  now: Date = new Date(),
): Promise<AccountExportFile> {
  const memberships = await withUser(pool, userId, async (client) => {
    const res = await client.query<{
      workspace_id: string;
      role: string;
      created_at: Date;
      name: string;
      slug: string;
    }>(
      `select m.workspace_id, m.role, m.created_at, w.name, w.slug
         from memberships m join workspaces w on w.id = m.workspace_id
        where m.user_id = $1 order by m.created_at, m.workspace_id limit $2`,
      [userId, MAX_WORKSPACES],
    );
    return res.rows;
  });
  const workspaces: WorkspaceExport[] = [];
  for (const m of memberships) {
    try {
      workspaces.push(
        await withMember(pool, userId, m.workspace_id, "viewer", async (client) => {
          const sites = await client.query<{
            id: string;
            domain: string;
            display_name: string;
            status: string;
            verified_at: Date | null;
            archived_at: Date | null;
            created_at: Date;
          }>(
            `select id, domain, display_name, status, verified_at, archived_at, created_at
               from sv_sites where created_by = $1 order by created_at, id`,
            [userId],
          );
          const runs = await client.query<{
            id: string;
            site_id: string;
            status: string;
            pages_found: number;
            failure_code: string | null;
            created_at: Date;
            finished_at: Date | null;
          }>(
            `select id, site_id, status, pages_found, failure_code, created_at, finished_at
               from sv_audit_runs where requested_by = $1 order by created_at, id`,
            [userId],
          );
          const events = await client.query<{
            action: string;
            target_type: string | null;
            target_id: string | null;
            created_at: Date;
          }>(
            `select action, target_type, target_id, created_at
               from audit_log where actor_user_id = $1 order by id limit $2`,
            [userId, MAX_EVENTS],
          );
          // One row per workspace, so its admins can see that a member exported their own data.
          await client.query(
            `insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id)
             values ($1, $2, 'account.export', 'user', $3)`,
            [m.workspace_id, userId, userId],
          );
          return {
            workspaceId: m.workspace_id,
            name: m.name,
            slug: m.slug,
            role: m.role,
            memberSince: m.created_at.toISOString(),
            sitesAdded: sites.rows.map((r) => ({
              id: r.id,
              domain: r.domain,
              displayName: r.display_name,
              status: r.status,
              verifiedAt: iso(r.verified_at),
              archivedAt: iso(r.archived_at),
              createdAt: iso(r.created_at) ?? "",
            })),
            auditRunsStarted: runs.rows.map((r) => ({
              id: r.id,
              siteId: r.site_id,
              status: r.status,
              pagesFound: r.pages_found,
              failureCode: r.failure_code,
              createdAt: iso(r.created_at) ?? "",
              finishedAt: iso(r.finished_at),
            })),
            auditEvents: events.rows.map((r) => ({
              action: r.action,
              targetType: r.target_type,
              targetId: r.target_id,
              at: iso(r.created_at) ?? "",
            })),
          } satisfies WorkspaceExport;
        }),
      );
    } catch (error) {
      // A membership that vanished between the two reads is skipped. Anything else is a real error.
      if (!(error instanceof TenantError)) throw error;
    }
  }
  return {
    format: "rasad-account-export-v1",
    exportedAt: now.toISOString(),
    note: "Your own data only. Other members' data, password hashes, session secrets and workspace credit records are not included.",
    account,
    workspaces,
  };
}
