interface Actor {
  subjectId: string;
  workspaceId: string;
}
interface SiteSummary {
  id: string;
  domain: string;
  status: "pending" | "verified" | "archived";
}

export interface McpSitesFixtureInput {
  // This is an already validated, server-built context in the fixture. Never populate it from tool arguments.
  context: Actor & { scopes: readonly string[] };
  requestedWorkspaceId?: string;
  readSites: (
    actor: Actor,
  ) => Promise<{ asOf: string; sites: readonly (SiteSummary & { workspaceId: string })[] }>;
}

export type McpSitesFixtureResult =
  | { status: "ok"; source: "rasad_workspace"; asOf: string; sites: SiteSummary[] }
  | { status: "forbidden" | "unavailable" };

/** Unmounted fixture for the first read-only tool. It does not authenticate actors or accept credentials. */
export async function listMcpFixtureSites({
  context,
  requestedWorkspaceId,
  readSites,
}: McpSitesFixtureInput): Promise<McpSitesFixtureResult> {
  const { subjectId, workspaceId, scopes } = context;
  if (
    !subjectId ||
    !workspaceId ||
    !scopes.includes("sites:read") ||
    (requestedWorkspaceId !== undefined && requestedWorkspaceId !== workspaceId)
  ) {
    return { status: "forbidden" };
  }
  try {
    const snapshot = await readSites({ subjectId, workspaceId });
    if (
      snapshot.sites.some((site) => site.workspaceId !== workspaceId) ||
      !Number.isFinite(Date.parse(snapshot.asOf))
    ) {
      return { status: "unavailable" };
    }
    const sites = snapshot.sites.map(({ id, domain, status }) => ({ id, domain, status }));
    return { status: "ok", source: "rasad_workspace", asOf: snapshot.asOf, sites };
  } catch {
    return { status: "unavailable" };
  }
}
