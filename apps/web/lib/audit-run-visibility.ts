import { diffCompletedRun, latestRun, recentRuns } from "@seo-geo/db/sites";

type RunReader = Parameters<typeof latestRun>[0];
type AuditAccess =
  | { audit: "latest_only"; advancedComparisons: false }
  | { audit: "history"; advancedComparisons: boolean };

/** Called inside verified membership. `access` must come from trusted server-side policy. */
export async function selectAuditRuns(
  db: RunReader,
  workspaceId: string,
  siteId: string,
  access: AuditAccess,
) {
  const history = access.audit === "history";
  const latest = history ? null : await latestRun(db, workspaceId, siteId);
  // The existing page's recent list is not a full historical browsing surface.
  const runs = history ? await recentRuns(db, workspaceId, siteId, 5) : latest ? [latest] : [];
  const run = runs[0] ?? null;
  return {
    run,
    runs,
    comparison: () =>
      history && access.advancedComparisons && run?.status === "completed"
        ? diffCompletedRun(db, workspaceId, siteId, run.id)
        : Promise.resolve(null),
  };
}
