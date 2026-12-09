// ADR-016 slice B part 2: the workspaces the weekly tracking job runs for (function from 0033).
// Ids and the stored plan only.
import type { Queryable } from "./sv-usage.js";

export interface TrackingWorkspace {
  workspaceId: string;
  plan: string;
}

export async function listTrackingWorkspaces(
  db: Queryable,
  limit: number,
): Promise<TrackingWorkspace[]> {
  const r = await db.query("select workspace_id, plan from ai_tracking_workspaces($1)", [
    Math.floor(limit),
  ]);
  return r.rows.map((row) => ({ workspaceId: String(row.workspace_id), plan: String(row.plan) }));
}
