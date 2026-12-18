// US-1.4: the "what changed" read for the audit page. Compares the two newest completed runs of
// a site as of the displayed run, read-side only (nothing is stored): pages checked then and now, findings then and now,
// and the problem types (codes) that are new or resolved, with the number of distinct pages each
// type hits. Null if the displayed completed run has no preceding completed run.
import type { Queryable } from "./sv-usage.js";

export interface DiffCode {
  code: string;
  /** Distinct pages this problem type was found on. */
  pages: number;
}

export interface RunDiff {
  previousRunId: string;
  previousFinishedAt: Date | null;
  pagesBefore: number;
  pagesAfter: number;
  totalBefore: number;
  totalAfter: number;
  /** Problem types in the displayed run that the preceding one did not have. */
  newCodes: DiffCode[];
  /** Problem types in the preceding run that were not seen in the displayed run. */
  resolvedCodes: DiffCode[];
}

interface CodeCount {
  code: string;
  pages: number;
  total: number;
}

async function codeCounts(db: Queryable, workspaceId: string, runId: string): Promise<CodeCount[]> {
  const r = await db.query(
    `select code, count(distinct url) as pages, count(*) as total
       from sv_audit_findings where run_id = $1 and workspace_id = $2
      group by code order by code`,
    [runId, workspaceId],
  );
  return r.rows.map((row) => ({
    code: String(row.code),
    pages: Number(row.pages),
    total: Number(row.total),
  }));
}

/** Compare the displayed completed audit to its immediate completed predecessor. */
export async function diffCompletedRun(
  db: Queryable,
  workspaceId: string,
  siteId: string,
  displayedRunId: string,
): Promise<RunDiff | null> {
  const runs = await db.query(
    `with displayed as (
       select id, created_at from sv_audit_runs
        where site_id = $1 and workspace_id = $2 and id = $3 and status = 'completed'
     )
     select r.id, r.pages_found, r.finished_at
       from sv_audit_runs r join displayed d on (r.created_at, r.id) <= (d.created_at, d.id)
      where r.site_id = $1 and r.workspace_id = $2 and r.status = 'completed'
      order by r.created_at desc, r.id desc limit 2`,
    [siteId, workspaceId, displayedRunId],
  );
  const [latest, previous] = runs.rows;
  if (latest?.id !== displayedRunId || previous === undefined) return null;
  const after = await codeCounts(db, workspaceId, displayedRunId);
  const before = await codeCounts(db, workspaceId, String(previous.id));
  const afterByCode = new Map(after.map((c) => [c.code, c]));
  const beforeByCode = new Map(before.map((c) => [c.code, c]));
  const sum = (rows: CodeCount[]): number => rows.reduce((n, c) => n + c.total, 0);
  return {
    previousRunId: String(previous.id),
    previousFinishedAt: previous.finished_at instanceof Date ? previous.finished_at : null,
    pagesBefore: Number(previous.pages_found),
    pagesAfter: Number(latest.pages_found),
    totalBefore: sum(before),
    totalAfter: sum(after),
    newCodes: after
      .filter((c) => !beforeByCode.has(c.code))
      .map((c) => ({ code: c.code, pages: c.pages })),
    resolvedCodes: before
      .filter((c) => !afterByCode.has(c.code))
      .map((c) => ({ code: c.code, pages: c.pages })),
  };
}
