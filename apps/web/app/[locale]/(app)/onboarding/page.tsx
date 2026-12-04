import { translate } from "@seo-geo/i18n";
import { notFound, redirect } from "next/navigation";
import { OnboardingForm } from "../../../../components/onboarding-form";
import { resolveLocale } from "../../../../lib/locale";
import { getSession } from "../../../../lib/session";
import { getWorkspaceService } from "../../../../lib/tenancy-service";
import { createWorkspaceAction } from "./actions";

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  const session = await getSession();
  if (session !== null) {
    // Someone who already has a workspace does not onboard again.
    const mine = await getWorkspaceService()
      .listWorkspaces(session.userId)
      .catch(() => []);
    const first = mine[0];
    if (first !== undefined) redirect(`/${lang}/w/${first.slug}/today`);
  }
  return (
    <main id="main">
      <h1>{translate(lang, "onboarding.workspace.title")}</h1>
      <p>{translate(lang, "onboarding.workspace.hint")}</p>
      <OnboardingForm
        action={createWorkspaceAction.bind(null, lang)}
        labels={{
          name: translate(lang, "onboarding.workspace.name.label"),
          slug: translate(lang, "onboarding.workspace.slug.label"),
          slugHint: translate(lang, "onboarding.workspace.slug.hint"),
          submit: translate(lang, "onboarding.workspace.submit"),
          errors: {
            invalid: translate(lang, "onboarding.workspace.error.invalid"),
            slugTaken: translate(lang, "onboarding.workspace.error.slugTaken"),
            unverified: translate(lang, "onboarding.workspace.error.unverified"),
            generic: translate(lang, "onboarding.workspace.error.generic"),
            rateLimited: translate(lang, "onboarding.workspace.error.rateLimited"),
          },
        }}
      />
    </main>
  );
}
