import { translate } from "@seo-geo/i18n";
import { resolveLocale } from "../../../../lib/locale";
import { notFound } from "next/navigation";

export default async function OnboardingPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  return (
    <main id="main">
      <h1>{translate(resolved.lang, "onboarding.workspace.title")}</h1>
      <p>{translate(resolved.lang, "onboarding.security.title")}</p>
    </main>
  );
}
