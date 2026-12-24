"use server";

import { redirect } from "next/navigation";
import { getAuthServer } from "../../../../../../lib/auth-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";
import { RULES, withinLimit } from "../../../../../../lib/rate-limits";
import { readSessionToken } from "../../../../../../lib/settings-data";

export interface ProfileState {
  status: "idle" | "saved" | "invalid" | "failed" | "rateLimited";
}

/** The workspace slug must be one the user belongs to, so a forged form cannot reach another tenant. */
export async function saveProfileAction(
  locale: string,
  ws: string,
  _previous: ProfileState,
  form: FormData,
): Promise<ProfileState> {
  const resolved = resolveLocale(locale);
  if (resolved === null) redirect("/ar/login");
  const context = await getWorkspaceContext(ws);
  const token = await readSessionToken();
  if (token === undefined) redirect(`/${resolved.lang}/login`);
  if (!(await withinLimit(RULES.profileSave, context.userId))) return { status: "rateLimited" };
  let result;
  try {
    result = await getAuthServer().service.updateProfile(token, {
      displayName: form.get("displayName"),
      locale: form.get("locale"),
      numberingSystem: form.get("numberingSystem"),
    });
  } catch {
    return { status: "failed" };
  }
  if (!result.ok && result.error === "unauthenticated") redirect(`/${resolved.lang}/login`);
  if (!result.ok) return { status: "invalid" };
  const chosen = form.get("locale") === "en" ? "en" : "ar";
  // The page is rendered for the chosen language, so a language change moves to that URL.
  redirect(`/${chosen}/w/${ws}/settings?saved=1`);
}

/** Signs out one of the user's own sessions. A session of someone else is a no-op. */
export async function revokeSessionAction(
  locale: string,
  ws: string,
  form: FormData,
): Promise<void> {
  const resolved = resolveLocale(locale);
  if (resolved === null) redirect("/ar/login");
  const context = await getWorkspaceContext(ws);
  const token = await readSessionToken();
  if (token === undefined) redirect(`/${resolved.lang}/login`);
  if (!(await withinLimit(RULES.sessionRevoke, context.userId))) {
    redirect(`/${resolved.lang}/w/${ws}/settings?error=rateLimited`);
  }
  try {
    await getAuthServer().service.revokeSessionById(token, form.get("sessionId"));
  } catch {
    // The list is read again below; a failed revoke leaves the session in it.
  }
  redirect(`/${resolved.lang}/w/${ws}/settings`);
}

/** Confirmed bulk sign-out of the caller's other sessions. The form supplies no IDs. */
export async function revokeOtherSessionsAction(
  locale: string,
  ws: string,
  form: FormData,
): Promise<void> {
  const resolved = resolveLocale(locale);
  if (resolved === null) redirect("/ar/login");
  const target = `/${resolved.lang}/w/${ws}/settings`;
  const context = await getWorkspaceContext(ws);
  const token = await readSessionToken();
  if (token === undefined) redirect(`/${resolved.lang}/login`);
  if (form.get("confirm") !== "yes") redirect(target);
  if (!(await withinLimit(RULES.sessionRevoke, context.userId)))
    redirect(`${target}?error=rateLimited`);
  let result;
  try {
    result = await getAuthServer().service.revokeOtherSessions(token);
  } catch {
    redirect(`${target}?error=sessionRevokeFailed`);
  }
  if (!result.ok) redirect(`${target}?error=sessionRevokeFailed`);
  redirect(target);
}
