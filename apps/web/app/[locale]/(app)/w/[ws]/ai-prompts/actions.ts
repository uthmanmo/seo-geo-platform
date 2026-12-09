"use server";

import { redirect } from "next/navigation";
import { addPrompt, setPromptActive } from "../../../../../../lib/ai-prompts-service";
import { resolveLocale } from "../../../../../../lib/locale";
import { getWorkspaceContext } from "../../../../../../lib/workspace-context";

const text = (form: FormData, k: string): string => {
  const v = form.get(k);
  return typeof v === "string" ? v : "";
};

/** Adds a tracked prompt, then returns to the page with a notice or an error code. */
export async function addPromptAction(locale: string, ws: string, form: FormData): Promise<void> {
  const lang = resolveLocale(locale)?.lang ?? "ar";
  const context = await getWorkspaceContext(ws);
  const result = await addPrompt(context.userId, context.workspaceId, {
    prompt: text(form, "prompt"),
    target: text(form, "target"),
    lang: lang === "ar" ? "ar" : "en",
  });
  redirect(`/${lang}/w/${ws}/ai-prompts?${result.ok ? "notice=added" : `error=${result.error}`}`);
}

/** Pauses or resumes a prompt. The prompt id comes from a hidden field and is checked against the workspace. */
export async function setPromptActiveAction(
  locale: string,
  ws: string,
  active: boolean,
  form: FormData,
): Promise<void> {
  const lang = resolveLocale(locale)?.lang ?? "ar";
  const context = await getWorkspaceContext(ws);
  const result = await setPromptActive(
    context.userId,
    context.workspaceId,
    text(form, "promptId"),
    active,
  );
  redirect(`/${lang}/w/${ws}/ai-prompts?${result.ok ? "notice=updated" : `error=${result.error}`}`);
}
