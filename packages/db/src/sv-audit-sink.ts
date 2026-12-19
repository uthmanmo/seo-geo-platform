// Z2.4: writes an audit run's state and findings (tables from migration 0018). The shape matches
// `AuditSink` in packages/core/src/audit-runner.ts (structural, so db does not depend on core).
// It must run as the JOB (workspace set, no user): the policies refuse user writes. Findings go in
// as one multi-row insert per call. Detail is cut to 200 characters (the column check).
import type { Queryable } from "./sv-usage.js";

export interface SinkFinding {
  url: string;
  source: "html" | "cwv" | "robots";
  code: string;
  detail?: string;
}

export interface DbAuditSink {
  start(): Promise<void>;
  add(findings: SinkFinding[]): Promise<void>;
  progress(pagesChecked: number): Promise<void>;
  finish(result: {
    status: "completed" | "failed" | "canceled";
    pagesFound: number;
    failureCode?: string;
  }): Promise<void>;
}

const MAX_PER_INSERT = 200;

export function createDbAuditSink(
  db: Queryable,
  input: { workspaceId: string; runId: string },
): DbAuditSink {
  return {
    async start() {
      await db.query(
        "update sv_audit_runs set status = 'running', started_at = now() where id = $1 and workspace_id = $2 and status = 'queued'",
        [input.runId, input.workspaceId],
      );
    },
    async add(findings) {
      for (let i = 0; i < findings.length; i += MAX_PER_INSERT) {
        const chunk = findings.slice(i, i + MAX_PER_INSERT);
        const params: unknown[] = [input.workspaceId, input.runId];
        const values = chunk.map((f) => {
          params.push(
            f.url.slice(0, 2048),
            f.source,
            f.code,
            f.detail === undefined ? null : f.detail.slice(0, 200),
          );
          const n = params.length;
          return `($1, $2, $${String(n - 3)}, $${String(n - 2)}, $${String(n - 1)}, $${String(n)})`;
        });
        await db.query(
          `insert into sv_audit_findings (workspace_id, run_id, url, source, code, detail) values ${values.join(", ")}`,
          params,
        );
      }
    },
    async progress(pagesChecked) {
      if (!Number.isSafeInteger(pagesChecked) || pagesChecked < 1) return;
      await db.query(
        `update sv_audit_runs set pages_found = $3
          where id = $1 and workspace_id = $2 and status = 'running' and pages_found < $3`,
        [input.runId, input.workspaceId, pagesChecked],
      );
    },
    async finish(result) {
      await db.query(
        `update sv_audit_runs set status = $3, pages_found = $4, failure_code = $5, finished_at = now()
          where id = $1 and workspace_id = $2 and status in ('queued', 'running')`,
        [
          input.runId,
          input.workspaceId,
          result.status,
          result.pagesFound,
          result.failureCode ?? null,
        ],
      );
    },
  };
}

export interface QueuedRunRow {
  runId: string;
  domain: string;
  siteVerified: boolean;
}

/**
 * Oldest queued run of this workspace with its site, or null. The site status is read NOW, so a
 * site archived after the run was queued comes back with siteVerified false. Same shape as
 * `QueuedRun` in packages/core/src/audit-job.ts. Does not change anything: the sink's start() moves it.
 */
export function loadNextQueuedRun(
  db: Queryable,
  workspaceId: string,
): Promise<QueuedRunRow | null> {
  return loadQueued(db, workspaceId, null);
}

/** The given run, only while it is still queued (a job for a run already started or finished gets null). */
export function loadQueuedRun(
  db: Queryable,
  workspaceId: string,
  runId: string,
): Promise<QueuedRunRow | null> {
  return loadQueued(db, workspaceId, runId);
}

async function loadQueued(
  db: Queryable,
  workspaceId: string,
  runId: string | null,
): Promise<QueuedRunRow | null> {
  const r = await db.query(
    `select r.id, s.domain::text as domain, (s.status = 'verified') as verified
       from sv_audit_runs r
       join sv_sites s on s.id = r.site_id and s.workspace_id = r.workspace_id
      where r.workspace_id = $1 and r.status = 'queued' and ($2::uuid is null or r.id = $2::uuid)
      order by r.created_at, r.id
      limit 1`,
    [workspaceId, runId],
  );
  const row = r.rows[0];
  if (row === undefined) return null;
  return { runId: String(row.id), domain: String(row.domain), siteVerified: row.verified === true };
}
