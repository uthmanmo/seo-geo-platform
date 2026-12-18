// Z3.3: reads of audit runs and findings for the results page, inside the caller's tenant
// transaction (read: any member of the workspace). Read only: no write, no DELETE.
import type { Queryable } from "./sv-usage.js";

export type RunStatus = "queued" | "running" | "completed" | "failed" | "canceled";

export interface AuditRunRow {
  id: string;
  status: RunStatus;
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
    `select id, status, pages_found, failure_code, created_at, started_at, finished_at
       from sv_audit_runs where site_id = $1 and workspace_id = $2
      order by created_at desc, id desc limit 1`,
    [siteId, workspaceId],
  );
  const row = r.rows[0];
  if (row === undefined) return null;
  const created = asDate(row.created_at);
  if (created === null) throw new Error("a not-null timestamp column came back null");
  return {
    id: String(row.id),
    status: row.status as RunStatus,
    pagesFound: Number(row.pages_found),
    failureCode: typeof row.failure_code === "string" ? row.failure_code : null,
    createdAt: created,
    startedAt: asDate(row.started_at),
    finishedAt: asDate(row.finished_at),
  };
}

function toRun(row: Record<string, unknown>): AuditRunRow {
  const created = asDate(row.created_at);
  if (created === null) throw new Error("a not-null timestamp column came back null");
  return {
    id: String(row.id),
    status: row.status as RunStatus,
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
    `select id, status, pages_found, failure_code, created_at, started_at, finished_at
       from sv_audit_runs where site_id = $1 and workspace_id = $2
      order by created_at desc, id desc limit $3`,
    [siteId, workspaceId, n],
  );
  return r.rows.map((row) => toRun(row));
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
