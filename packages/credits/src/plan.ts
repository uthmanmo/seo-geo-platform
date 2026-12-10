// The plan of a workspace, stored on the workspace row (migration 0030). It replaces the stop-gap that
// guessed the plan from the monthly grant amount. A workspace always has one: the default is 'basic'.
// Only the owner role (billing, operators) can change it; the app role has no privilege on the column.
import { isUuid, withSystemWorkspace } from "@seo-geo/tenancy";
import type pg from "pg";

export const WORKSPACE_PLANS = ["basic", "pro", "agency"] as const;
export type WorkspacePlan = (typeof WORKSPACE_PLANS)[number];

// The per-plan audit page caps are DECIDED (owner z-series approval 2026-12-10 08:08; record
// docs/product/owner-decisions-2026-12-10-z-series.md item 3): Basic 100, Pro 500, Agency 1000.
// One analyzed page costs 1 credit (owner-approved model, Dec 8), so the cap is also the credit
// reservation the worker takes before a crawl.
export const DEFAULT_AUDIT_PAGE_LIMITS: Readonly<Record<WorkspacePlan, number>> = {
  basic: 100,
  pro: 500,
  agency: 1000,
};

export function isWorkspacePlan(value: unknown): value is WorkspacePlan {
  return typeof value === "string" && (WORKSPACE_PLANS as readonly string[]).includes(value);
}

/** The stored plan. Throws when the workspace does not exist or holds a name outside the list. */
export async function readWorkspacePlan(
  pool: pg.Pool,
  workspaceId: string,
): Promise<WorkspacePlan> {
  if (!isUuid(workspaceId)) throw new Error("invalid workspace");
  return withSystemWorkspace(pool, workspaceId, async (c) => {
    const r = await c.query<{ plan: string }>("select plan from workspaces where id = $1", [
      workspaceId,
    ]);
    const plan = r.rows[0]?.plan;
    if (!isWorkspacePlan(plan)) throw new Error("workspace plan unavailable");
    return plan;
  });
}

/**
 * Sets the plan and writes an audit row with the old and new plan. Run it with the OWNER role pool
 * (it is the only role allowed to write the column). Not wired to payments: billing will call it.
 */
export async function setWorkspacePlan(
  ownerPool: pg.Pool,
  input: { workspaceId: string; plan: WorkspacePlan; actorUserId?: string },
): Promise<{ from: WorkspacePlan; to: WorkspacePlan }> {
  if (!isUuid(input.workspaceId) || !isWorkspacePlan(input.plan))
    throw new Error("invalid plan change");
  const c = await ownerPool.connect();
  try {
    await c.query("begin");
    const cur = await c.query<{ plan: string }>(
      "select plan from workspaces where id = $1 for update",
      [input.workspaceId],
    );
    const from = cur.rows[0]?.plan;
    if (!isWorkspacePlan(from)) throw new Error("workspace not found");
    if (from !== input.plan) {
      await c.query("update workspaces set plan = $2, updated_at = now() where id = $1", [
        input.workspaceId,
        input.plan,
      ]);
      await c.query(
        `insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
         values ($1, $2, 'workspace.plan_changed', 'workspace', $4, $3::jsonb)`,
        [
          input.workspaceId,
          input.actorUserId ?? null,
          JSON.stringify({ from, to: input.plan }),
          input.workspaceId,
        ],
      );
    }
    await c.query("commit");
    return { from, to: input.plan };
  } catch (error) {
    await c.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    c.release();
  }
}
