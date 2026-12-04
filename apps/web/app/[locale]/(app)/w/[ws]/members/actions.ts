"use server";

import { redirect } from "next/navigation";
import { resolveLocale } from "../../../../../../lib/locale";
import { memberErrorOf } from "../../../../../../lib/members-data";
import { RULES, withinLimit } from "../../../../../../lib/rate-limits";
import { getWorkspaceService } from "../../../../../../lib/tenancy-service";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";

/** Both actions take the actor and the workspace from the session and the URL slug, never the form. */
async function actor(locale: string, ws: string) {
  const resolved = resolveLocale(locale);
  if (resolved === null) redirect("/ar/login");
  const context = await getWorkspaceContext(ws);
  return { lang: resolved.lang, context };
}

export async function changeRoleAction(locale: string, ws: string, form: FormData): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const target = form.get("userId");
  let error: string | null = null;
  if (!(await withinLimit(RULES.memberChange, context.userId))) {
    redirect(`/${lang}/w/${ws}/members?error=rateLimited`);
  }
  try {
    await getWorkspaceService().changeRole(
      context.userId,
      context.workspaceId,
      typeof target === "string" ? target : "",
      form.get("role"),
    );
  } catch (caught) {
    error = memberErrorOf(caught);
  }
  redirect(`/${lang}/w/${ws}/members${error === null ? "" : `?error=${error}`}`);
}

export async function removeMemberAction(
  locale: string,
  ws: string,
  form: FormData,
): Promise<void> {
  const { lang, context } = await actor(locale, ws);
  const target = form.get("userId");
  let error: string | null = null;
  if (!(await withinLimit(RULES.memberChange, context.userId))) {
    redirect(`/${lang}/w/${ws}/members?error=rateLimited`);
  }
  try {
    await getWorkspaceService().removeMember(
      context.userId,
      context.workspaceId,
      typeof target === "string" ? target : "",
    );
  } catch (caught) {
    error = memberErrorOf(caught);
  }
  redirect(`/${lang}/w/${ws}/members${error === null ? "" : `?error=${error}`}`);
}
