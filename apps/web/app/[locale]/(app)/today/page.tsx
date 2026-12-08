import { notFound, redirect } from "next/navigation";
import { resolveLocale } from "../../../../lib/locale";
import { getSession } from "../../../../lib/session";
import { getWorkspaceService } from "../../../../lib/tenancy-service";

// The sidebar Today link lands here: send the user to their first workspace's Today page, or to
// onboarding when there is no workspace yet (same rule as the onboarding page itself).
export default async function TodayRedirectPage({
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
  redirect(`/${lang}/w/${first.slug}/today`);
}
