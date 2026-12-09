"use server";

import { randomUUID } from "node:crypto";
import { isUuid } from "@seo-geo/tenancy";
import { redirect } from "next/navigation";
import { runAiCheck, type AiCheckOutcome } from "../../../../../../lib/ai-check-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";

/**
 * Backend of the manual AI check. No page calls it yet (the UI is a separate, owner-gated change).
 * The actor and the workspace come from the session and the URL slug, never from the form. While the
 * live switch is off it answers not_live and does nothing else.
 */
export async function runAiCheckAction(
  locale: string,
  ws: string,
  form: FormData,
): Promise<AiCheckOutcome> {
  const resolved = resolveLocale(locale);
  if (resolved === null) return { ok: false, error: "invalid" };
  const context = await getWorkspaceContext(ws);
  const text = (k: string): string => {
    const v = form.get(k);
    return typeof v === "string" ? v : "";
  };
  const key = text("key");
  return runAiCheck(context.userId, context.workspaceId, {
    checkId: isUuid(key) ? key : randomUUID(),
    prompt: text("prompt"),
    target: text("target"),
    lang: resolved.lang === "ar" ? "ar" : "en",
  });
}

/** The form action: runs the check, then returns to the page with a notice or an error code. */
export async function submitAiCheckAction(
  locale: string,
  ws: string,
  form: FormData,
): Promise<void> {
  const lang = resolveLocale(locale)?.lang ?? "ar";
  const result = await runAiCheckAction(locale, ws, form);
  redirect(`/${lang}/w/${ws}/ai-check?${result.ok ? "notice=done" : `error=${result.error}`}`);
}
