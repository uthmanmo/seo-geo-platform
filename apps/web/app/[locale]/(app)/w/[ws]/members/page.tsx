import { getWorkspaceContext, toScreenRole } from "../../../../../../lib/workspace-context";
import { WorkspaceScreen } from "../../../../../../components/workspace-screen";

export default async function MembersPage({
  params,
}: {
  params: Promise<{ locale: string; ws: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const workspace = await getWorkspaceContext(ws);
  const role = toScreenRole(workspace.role);
  return (
    <WorkspaceScreen
      locale={locale === "en" ? "en" : "ar"}
      title="members"
      scenario="success"
      role={role}
    />
  );
}
