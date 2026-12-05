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
