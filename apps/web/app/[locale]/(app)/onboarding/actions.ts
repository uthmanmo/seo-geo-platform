"use server";

import { redirect } from "next/navigation";
import { createWorkspaceForUser } from "../../../../lib/onboarding";
import { resolveLocale } from "../../../../lib/locale";
import { RULES, withinLimit } from "../../../../lib/rate-limits";
import { getSession } from "../../../../lib/session";
import { getWorkspaceService } from "../../../../lib/tenancy-service";

export interface OnboardingState {
  error: "invalid" | "slugTaken" | "unverified" | "generic" | "rateLimited" | null;
}

export async function createWorkspaceAction(
  locale: string,
  _previous: OnboardingState,
  form: FormData,
): Promise<OnboardingState> {
  const resolved = resolveLocale(locale);
  const session = await getSession();
  if (resolved === null || session === null) redirect(`/${resolved?.lang ?? "ar"}/login`);
  if (!(await withinLimit(RULES.workspaceCreate, session.userId))) return { error: "rateLimited" };
  const name = form.get("name");
  const slug = form.get("slug");
  const result = await createWorkspaceForUser(getWorkspaceService(), session.userId, {
    name: typeof name === "string" ? name : "",
    slug: typeof slug === "string" ? slug : "",
  });
  if (!result.ok) return { error: result.error };
  redirect(`/${resolved.lang}/w/${result.slug}/today`);
}
