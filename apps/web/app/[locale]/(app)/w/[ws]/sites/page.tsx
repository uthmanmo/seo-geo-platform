import { WorkspaceScreen } from "../../../../../../components/workspace-screen";
import type { ScreenScenario, WorkspaceRole } from "../../../../../../mocks/workspace";

export default async function SitesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ scenario?: ScreenScenario; role?: WorkspaceRole }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  return (
    <WorkspaceScreen
      locale={locale === "en" ? "en" : "ar"}
      title="sites"
      scenario={query.scenario ?? "success"}
      role={query.role ?? "owner"}
    />
  );
}
