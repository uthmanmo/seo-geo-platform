// P1-01C: cancel a run, reap stuck runs, and the cancel signal the runner reads. Functions are in
// migration 0023. Cancel runs in the caller's tenant transaction as a user (owner or admin); the
// reaper and the signal run as the job (workspace set or none, no user).
import type { Queryable } from "./sv-usage.js";

export type CancelOutcome = "canceled" | "cancel_requested" | "finished" | "not_found";

/** Owner or admin of the current workspace. Others: the database raises 42501. */
export async function requestRunCancel(db: Queryable, runId: string): Promise<CancelOutcome> {
  const r = await db.query("select sv_audit_run_cancel($1) as outcome", [runId]);
  return cancelOutcome(r.rows[0]?.outcome);
}

function cancelOutcome(outcome: unknown): CancelOutcome {
  if (
    outcome === "canceled" ||
    outcome === "cancel_requested" ||
    outcome === "finished" ||
    outcome === "not_found"
  )
    return outcome;
  throw new Error("unexpected cancel outcome");
}

/** Cancel only a run belonging to this exact site and workspace, under the existing role check. */
export async function requestSiteRunCancel(
  db: Queryable,
  scope: { workspaceId: string; siteId: string; runId: string },
): Promise<CancelOutcome> {
  const { workspaceId, siteId, runId } = scope;
  const result = await db.query(
    `select public.sv_audit_run_cancel(id) as outcome from public.sv_audit_runs
      where id = $1 and workspace_id = $2 and site_id = $3`,
    [runId, workspaceId, siteId],
  );
  if (result.rows[0] === undefined) return "not_found";
  return cancelOutcome(result.rows[0].outcome);
}

export interface ReapedRun {
  workspaceId: string;
  runId: string;
}

/** Job only. Closes running runs older than the given age as failed / timed_out. */
export async function reapStaleRuns(
  db: Queryable,
  olderThanSeconds: number,
  limit: number,
): Promise<ReapedRun[]> {
  const r = await db.query(
    "select out_workspace_id, out_run_id from sv_audit_runs_reap_stale($1, $2)",
    [Math.floor(olderThanSeconds), Math.floor(limit)],
  );
  return r.rows.map((row) => ({
    workspaceId: String(row.out_workspace_id),
    runId: String(row.out_run_id),
  }));
}

/** True when the run was canceled or a cancel was requested. Run it as the job for that workspace. */
export async function isCancelRequested(
  db: Queryable,
  workspaceId: string,
  runId: string,
): Promise<boolean> {
  const r = await db.query(
    `select (status = 'canceled' or cancel_requested_at is not null) as stop
       from sv_audit_runs where id = $1 and workspace_id = $2`,
    [runId, workspaceId],
  );
  return r.rows[0]?.stop === true;
}

/**
 * The runner's stop signal, backed by the database. Once it is true it stays true. When
 * `checkEveryMs` is more than 0, the database is read at most that often (owner config, no default
 * here): between reads the last answer is returned. A failed read does not stop the run (the run
 * time limit still applies).
 */
export function createCancelSignal(
  db: Queryable,
  ids: { workspaceId: string; runId: string },
  options: { checkEveryMs?: number; now?: () => number } = {},
): () => Promise<boolean> {
  const every = options.checkEveryMs ?? 0;
  const now = options.now ?? Date.now;
  let stopped = false;
  let last: number | null = null;
  return async () => {
    if (stopped) return true;
    const t = now();
    if (last !== null && every > 0 && t - last < every) return false;
    last = t;
    try {
      stopped = await isCancelRequested(db, ids.workspaceId, ids.runId);
    } catch {
      // keep going
    }
    return stopped;
  };
}
