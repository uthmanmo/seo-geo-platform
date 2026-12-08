import { getWorkspaceService } from "./tenancy-service";

/**
 * Where a sidebar link lands: the first workspace's <segment> page, or onboarding when the user
 * has no workspace yet (same rule as the onboarding page itself).
 */
export async function firstWorkspacePath(
  userId: string,
  lang: string,
  segment: string,
): Promise<string> {
  const mine = await getWorkspaceService()
    .listWorkspaces(userId)
    .catch(() => []);
  const first = mine[0];
  if (first === undefined) return `/${lang}/onboarding`;
  return `/${lang}/w/${first.slug}/${segment}`;
}
