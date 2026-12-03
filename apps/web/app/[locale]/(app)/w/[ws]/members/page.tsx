import { WorkspaceScreen } from "../../../../../../components/workspace-screen";
import type { WorkspaceRole } from "../../../../../../mocks/workspace";

export default async function MembersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ role?: WorkspaceRole }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  return (
    <WorkspaceScreen
      locale={locale === "en" ? "en" : "ar"}
      title="members"
      scenario="success"
      role={query.role ?? "viewer"}
    />
  );
}
