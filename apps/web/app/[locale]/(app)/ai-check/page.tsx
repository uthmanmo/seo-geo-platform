import { notFound, redirect } from "next/navigation";
import { resolveLocale } from "../../../../lib/locale";
import { firstWorkspacePath } from "../../../../lib/first-workspace";
import { getSession } from "../../../../lib/session";

// The sidebar AI visibility link lands here: send the user to their first
// workspace's AI check page, or to onboarding when there is no workspace yet.
export default async function AiCheckRedirectPage({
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
  redirect(await firstWorkspacePath(session.userId, lang, "ai-check"));
}
