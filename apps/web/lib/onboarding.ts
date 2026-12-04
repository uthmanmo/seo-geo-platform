export type OnboardingResult =
  | { ok: true; slug: string }
  | { ok: false; error: "invalid" | "slugTaken" | "unverified" | "generic" };

interface Creator {
  createWorkspace(userId: string, input: { name: unknown; slug: unknown }): Promise<{ id: string }>;
}

function codeOf(error: unknown): string | undefined {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = error.code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

/** Creates the workspace for the signed-in user and maps every failure to one of four messages. */
export async function createWorkspaceForUser(
  creator: Creator,
  userId: string,
  form: { name: string; slug: string },
): Promise<OnboardingResult> {
  try {
    await creator.createWorkspace(userId, form);
    return { ok: true, slug: form.slug.trim().toLowerCase() };
  } catch (error) {
    const code = codeOf(error);
    if (code === "validation") return { ok: false, error: "invalid" };
    if (code === "slug_taken") return { ok: false, error: "slugTaken" };
    if (code === "email_not_verified") return { ok: false, error: "unverified" };
    return { ok: false, error: "generic" };
  }
}
