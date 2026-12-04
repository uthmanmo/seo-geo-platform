import { readNumbering } from "../../../../../../lib/settings-data";
import { readBalanceLabel } from "../../../../../../lib/credits-balance";
import { getLedger } from "../../../../../../lib/credits-service";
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
  const lang = locale === "en" ? "en" : "ar";
  const digits = await readNumbering();
  const credits = await readBalanceLabel(
    workspace.workspaceId,
    lang,
    (id) => getLedger().balance(id),
    digits,
  );
  const query = await searchParams;
  return (
    <WorkspaceScreen
      locale={locale === "en" ? "en" : "ar"}
      title="credits"
      scenario={query.scenario ?? "success"}
      role={role}
      {...(credits === null ? {} : { credits })}
    />
  );
}
