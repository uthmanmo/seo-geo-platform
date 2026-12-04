import { getWorkspaceContext, toScreenRole } from "../../../../../../lib/workspace-context";
import { translate } from "@seo-geo/i18n";
import { resolveLocale } from "../../../../../../lib/locale";
import { notFound } from "next/navigation";
import { WorkspaceScreen } from "../../../../../../components/workspace-screen";

export default async function SettingsPage({
  params,
}: {
  params: Promise<{ locale: string; ws: string }>;
}): Promise<React.ReactNode> {
  const { locale, ws } = await params;
  const workspace = await getWorkspaceContext(ws);
  const role = toScreenRole(workspace.role);
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  return (
    <WorkspaceScreen
      locale={resolved.lang}
      title={translate(resolved.lang, "nav.settings")}
      scenario="success"
      role={role}
    />
  );
}
