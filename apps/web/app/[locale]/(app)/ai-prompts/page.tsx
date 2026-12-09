import { notFound, redirect } from "next/navigation";
import { resolveLocale } from "../../../../lib/locale";
import { firstWorkspacePath } from "../../../../lib/first-workspace";
import { getSession } from "../../../../lib/session";

// The sidebar Tracked prompts link lands here: send the user to their first
// workspace's tracked prompts page, or to onboarding when there is no workspace yet.
export default async function AiPromptsRedirectPage({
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
  redirect(await firstWorkspacePath(session.userId, lang, "ai-prompts"));
}
