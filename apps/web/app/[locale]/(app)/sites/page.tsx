import { notFound, redirect } from "next/navigation";
import { resolveLocale } from "../../../../lib/locale";
import { getSession } from "../../../../lib/session";
import { getWorkspaceService } from "../../../../lib/tenancy-service";

// The sidebar Sites link lands here: send the user to their first workspace's Sites page, or to
// onboarding when there is no workspace yet.
export default async function SitesRedirectPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const session = await getSession();
  if (session === null) notFound();
  const mine = await getWorkspaceService()
    .listWorkspaces(session.userId)
    .catch(() => []);
  const first = mine[0];
  if (first === undefined) redirect(`/${lang}/onboarding`);
  redirect(`/${lang}/w/${first.slug}/sites`);
}
