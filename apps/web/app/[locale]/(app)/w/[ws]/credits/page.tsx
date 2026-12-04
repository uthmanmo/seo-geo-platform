import { getWorkspaceContext, toScreenRole } from "../../../../../../lib/workspace-context";
import { WorkspaceScreen } from "../../../../../../components/workspace-screen";
import type { ScreenScenario } from "../../../../../../mocks/workspace";

export default async function CreditsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; ws: string }>;
  searchParams: Promise<{ scenario?: ScreenScenario }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const workspace = await getWorkspaceContext(ws);
  const role = toScreenRole(workspace.role);
  const query = await searchParams;
  return (
    <WorkspaceScreen
      locale={locale === "en" ? "en" : "ar"}
      title="credits"
      scenario={query.scenario ?? "success"}
      role={role}
    />
  );
}
