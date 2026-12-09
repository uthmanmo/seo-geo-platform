import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { translate } from "@seo-geo/i18n";
import { WorkspaceTabs } from "../../../../../components/workspace-tabs";
import { resolveLocale } from "../../../../../lib/locale";
import { getSession } from "../../../../../lib/session";
import { getWorkspaceService } from "../../../../../lib/tenancy-service";
import { findMembership } from "../../../../../lib/workspace-access";

/**
 * Tenant gate for every /w/<slug> page. The parent layout already requires a signed-in, verified
 * user. A slug the user does not belong to and a slug that does not exist both end in the same 404.
 */
export default async function WorkspaceLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string; ws: string }>;
}): Promise<ReactNode> {
  const { locale, ws } = await params;
  const session = await getSession();
  if (session === null) notFound();
  const service = getWorkspaceService();
  const membership = await findMembership(session.userId, ws, (id) => service.listWorkspaces(id));
  if (membership === null) notFound();
  const lang = resolveLocale(locale)?.lang ?? "en";
  const base = `/${lang}/w/${ws}`;
  const tabs = [
    { href: `${base}/today`, label: translate(lang, "nav.today") },
    { href: `${base}/sites`, label: translate(lang, "sites.title") },
    { href: `${base}/members`, label: translate(lang, "members.title") },
    { href: `${base}/ai-check`, label: translate(lang, "nav.geo") },
    { href: `${base}/ai-prompts`, label: translate(lang, "aiprompts.nav") },
    { href: `${base}/credits`, label: translate(lang, "nav.credits") },
    { href: `${base}/settings`, label: translate(lang, "nav.settings") },
  ];
  return (
    <>
      <WorkspaceTabs tabs={tabs} label={translate(lang, "nav.workspace")} />
      {children}
    </>
  );
}
