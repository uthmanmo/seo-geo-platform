import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { WorkspaceScreen } from "../../../../../../components/workspace-screen";
import type { ScreenScenario } from "../../../../../../mocks/workspace";

export default async function TodayPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ scenario?: ScreenScenario }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const query = await searchParams;
  return (
    <WorkspaceScreen
      locale={resolved.lang}
      title={translate(resolved.lang, "nav.today")}
      scenario={query.scenario ?? "success"}
      role="owner"
    />
  );
}
