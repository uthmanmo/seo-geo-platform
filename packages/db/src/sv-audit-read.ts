// Z3.3: reads of audit runs and findings for the results page, inside the caller's tenant
// transaction (read: any member of the workspace). Read only: no write, no DELETE.
import type { Queryable } from "./sv-usage.js";

export type RunStatus = "queued" | "running" | "completed" | "failed" | "canceled";

export interface AuditRunRow {
  id: string;
  status: RunStatus;
  /** The worker is still running, with a stored cancellation request. */
  cancellationPending: boolean;
  pagesFound: number;
  failureCode: string | null;
  createdAt: Date;
  startedAt: Date | null;
  finishedAt: Date | null;
}

function asDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  return typeof value === "string" ? new Date(value) : null;
}

/** The newest run of a site, or null when none was ever created. */
export async function latestRun(
  db: Queryable,
  workspaceId: string,
  siteId: string,
): Promise<AuditRunRow | null> {
  const r = await db.query(
    `select id, status, pages_found, failure_code, created_at, started_at, finished_at,
            (status = 'running' and cancel_requested_at is not null) as cancellation_pending
       from sv_audit_runs where site_id = $1 and workspace_id = $2
      order by created_at desc, id desc limit 1`,
    [siteId, workspaceId],
  );
  const row = r.rows[0];
  return row === undefined ? null : toRun(row);
}

function toRun(row: Record<string, unknown>): AuditRunRow {
  const created = asDate(row.created_at);
  if (created === null) throw new Error("a not-null timestamp column came back null");
  return {
    id: String(row.id),
    status: row.status as RunStatus,
    cancellationPending: row.cancellation_pending === true,
    pagesFound: Number(row.pages_found),
    failureCode: typeof row.failure_code === "string" ? row.failure_code : null,
    createdAt: created,
    startedAt: asDate(row.started_at),
    finishedAt: asDate(row.finished_at),
  };
}

/** The newest runs of a site, newest first, at most `limit` (1 to 50). */
export async function recentRuns(
  db: Queryable,
  workspaceId: string,
  siteId: string,
  limit: number,
): Promise<AuditRunRow[]> {
  const n = Math.min(Math.max(Math.trunc(limit), 1), 50);
  const r = await db.query(
    `select id, status, pages_found, failure_code, created_at, started_at, finished_at,
            (status = 'running' and cancel_requested_at is not null) as cancellation_pending
       from sv_audit_runs where site_id = $1 and workspace_id = $2
      order by created_at desc, id desc limit $3`,
    [siteId, workspaceId, n],
  );
  return r.rows.map((row) => toRun(row));
}

const HISTORY_PAGE_SIZE = 5;

/** Cursor uses the exact ordering tuple from a row in the same site/workspace, including SQL timestamp precision. */
export async function auditHistoryPage(
  db: Queryable,
  workspaceId: string,
  siteId: string,
  before?: string,
): Promise<{ runs: AuditRunRow[]; older: string | null }> {
  const r = await db.query(
    `select id, status, pages_found, failure_code, created_at, started_at, finished_at,
            (status = 'running' and cancel_requested_at is not null) as cancellation_pending
       from sv_audit_runs
      where site_id = $1 and workspace_id = $2
        and ($4::uuid is null or (created_at, id) < (
          select created_at, id from sv_audit_runs where site_id = $1 and workspace_id = $2 and id = $4
        ))
      order by created_at desc, id desc limit $3`,
    [siteId, workspaceId, HISTORY_PAGE_SIZE + 1, before ?? null],
  );
  const runs = r.rows.slice(0, HISTORY_PAGE_SIZE).map(toRun);
  return { runs, older: r.rows.length > HISTORY_PAGE_SIZE ? (runs.at(-1)?.id ?? null) : null };
}

/** A report can only be replayed read-only for a completed audit on the exact scoped site. */
export async function completedRunById(
  db: Queryable,
  workspaceId: string,
  siteId: string,
  runId: string,
): Promise<AuditRunRow | null> {
  const r = await db.query(
    `select id, status, pages_found, failure_code, created_at, started_at, finished_at,
            (status = 'running' and cancel_requested_at is not null) as cancellation_pending
       from sv_audit_runs where id = $3 and site_id = $1 and workspace_id = $2 and status = 'completed'`,
    [siteId, workspaceId, runId],
  );
  const row = r.rows[0];
  return row === undefined ? null : toRun(row);
}

export interface RunFindings {
  rows: { url: string; code: string }[];
  /** All findings of the run, even when `rows` was capped. */
  total: number;
}

/** Findings of one run (code and url only), capped at `limit` rows; `total` is the full count. */
export async function runFindings(
  db: Queryable,
  workspaceId: string,
  runId: string,
  limit: number,
): Promise<RunFindings> {
  if (!Number.isInteger(limit) || limit < 1 || limit > 50_000) throw new Error("invalid limit");
  const r = await db.query(
    `select url, code, count(*) over () as total
       from sv_audit_findings where run_id = $1 and workspace_id = $2
      order by created_at, id limit $3`,
    [runId, workspaceId, limit],
  );
  const first = r.rows[0];
  return {
    rows: r.rows.map((x) => ({ url: String(x.url), code: String(x.code) })),
    total: first === undefined ? 0 : Number(first.total),
  };
}

/**
 * Credits charged for one run: the `actual` of its ledger commit entry (key audit-run:<id>:commit,
 * written by the worker). The same number the ledger billed, so the page matches billing. Null when
 * there is no commit entry (a run from before credits were charged, or one not settled yet).
 */
export async function runCreditsCharged(
  db: Queryable,
  workspaceId: string,
  runId: string,
): Promise<number | null> {
  const r = await db.query(
    `select (meta->>'actual')::bigint as actual
       from credit_ledger
      where workspace_id = $1 and kind = 'commit' and idempotency_key = $2`,
    [workspaceId, `audit-run:${runId}:commit`],
  );
  const row = r.rows[0] as { actual: string | number | null } | undefined;
  if (row === undefined || row.actual === null) return null;
  return Number(row.actual);
}
