import { auditHistoryPage, completedRunById, diffCompletedRun, latestRun } from "@seo-geo/db/sites";
import { isUuid } from "@seo-geo/tenancy";

type RunReader = Parameters<typeof latestRun>[0];
interface AuditAccess {
  audit: "latest_only" | "history";
  advancedComparisons: boolean;
}

export interface AuditHistoryQuery {
  before?: unknown;
  auditRun?: unknown;
}

/** Called inside verified membership. Ignore every history selector until paid access is established. */
export async function selectAuditRuns(
  db: RunReader,
  workspaceId: string,
  siteId: string,
  access: AuditAccess,
  query: AuditHistoryQuery = {},
) {
  if (access.audit !== "history") {
    const run = await latestRun(db, workspaceId, siteId);
    return {
      run,
      runs: run ? [run] : [],
      history: null,
      historical: false,
      comparison: () => Promise.resolve(null),
    };
  }
  const { before, auditRun } = query;
  if ((before !== undefined && !isUuid(before)) || (auditRun !== undefined && !isUuid(auditRun)))
    return null;
  const selected =
    auditRun === undefined ? null : await completedRunById(db, workspaceId, siteId, auditRun);
  if (auditRun !== undefined && selected === null) return null;
  const { runs, older } = await auditHistoryPage(db, workspaceId, siteId, before);
  const run =
    selected ??
    (before === undefined ? (runs[0] ?? null) : await latestRun(db, workspaceId, siteId));
  return {
    run,
    runs,
    history: { older, pastFirstPage: before !== undefined, before },
    historical: selected !== null,
    comparison: () =>
      selected === null && access.advancedComparisons && run?.status === "completed"
        ? diffCompletedRun(db, workspaceId, siteId, run.id)
        : Promise.resolve(null),
  };
}
