import { firstPartyHistoryAccess } from "./first-party-history-access.ts";
import { renderLookerAuditCsvFixture } from "./looker-audit-csv.fixture.ts";

type Scope = Parameters<typeof firstPartyHistoryAccess>[0] & { siteId: string };
type Request = Omit<Parameters<typeof renderLookerAuditCsvFixture>[0], "rows" | "siteKey">;
interface AccessView {
  member: Parameters<typeof firstPartyHistoryAccess>[1];
  paid: Parameters<typeof firstPartyHistoryAccess>[2];
  sessionId: string;
  site: { workspaceId: string; siteId: string; verified: boolean };
}
interface FixtureDependencies {
  /** Re-read active session, membership, paid entitlement and verified site at each call. */
  access(scope: Scope): Promise<AccessView | null>;
  /** Reads only trusted, tenant-scoped and shape-checked audit results. */
  snapshots(
    scope: Scope,
    range: Pick<Request, "from" | "through">,
  ): Promise<{
    workspaceId: string;
    siteId: string;
    rows: Parameters<typeof renderLookerAuditCsvFixture>[0]["rows"];
  } | null>;
}
function permitted(view: AccessView | null, scope: Scope): view is AccessView {
  return (
    view !== null &&
    view.sessionId !== "" &&
    view.site.workspaceId === scope.workspaceId &&
    view.site.siteId === scope.siteId &&
    view.site.verified &&
    firstPartyHistoryAccess(scope, view.member, view.paid)?.exportCsv === true
  );
}

/** Offline request/download gate. No route, token, hosted file or provider transport. */
export async function prepareLookerAuditDownloadFixture(
  deps: FixtureDependencies,
  input: Scope & Request,
) {
  const { workspaceId, userId, siteId, version, source, from, through } = input;
  const scope = { workspaceId, userId, siteId };
  const denied = { status: "unavailable" } as const;
  try {
    const before = await deps.access({ ...scope });
    if (!permitted(before, scope)) return denied;
    const session = before.sessionId;
    const request = { version, source, from, through, siteKey: siteId };
    const validation = renderLookerAuditCsvFixture({ ...request, rows: [] });
    if (validation.status !== "no_data") return validation;
    const records = await deps.snapshots({ ...scope }, { from, through });
    const after = await deps.access({ ...scope });
    if (
      !permitted(after, scope) ||
      after.sessionId !== session ||
      records?.workspaceId !== workspaceId ||
      records.siteId !== siteId
    )
      return denied;
    return renderLookerAuditCsvFixture({ ...request, rows: records.rows });
  } catch {
    return denied;
  }
}
