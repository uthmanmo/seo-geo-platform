// P1-01B: finds queued audit runs across workspaces for the dispatch job (function from 0022).
// Ids only. The caller (worker) turns each pair into a queue job with singletonKey = run id.
import type { Queryable } from "./sv-usage.js";

export interface DispatchCandidate {
  workspaceId: string;
  runId: string;
}

export async function listQueuedRunsForDispatch(
  db: Queryable,
  minAgeSeconds: number,
  limit: number,
): Promise<DispatchCandidate[]> {
  const r = await db.query("select workspace_id, run_id from sv_audit_runs_to_dispatch($1, $2)", [
    Math.floor(minAgeSeconds),
    Math.floor(limit),
  ]);
  return r.rows.map((row) => ({
    workspaceId: String(row.workspace_id),
    runId: String(row.run_id),
  }));
}
