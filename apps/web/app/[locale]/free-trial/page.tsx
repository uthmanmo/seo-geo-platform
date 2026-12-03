import { translate } from "@seo-geo/i18n";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { RadarSweep } from "../../../../../packages/ui/motion/radar-sweep";
import { TrialLandingView } from "../../../../../packages/ui/patterns/trial-landing";
import { resolveLocale } from "../../../lib/locale";
import {
  fillTrialDays,
  trialSignupHref,
  TRIAL_GOALS,
  type TrialGoal,
} from "../../../lib/trial-landing";

const GOAL_KEY = {
  google: "trial.lp.goal.google",
  maps: "trial.lp.goal.maps",
  ai: "trial.lp.goal.ai",
  health: "trial.lp.goal.health",
} as const satisfies Record<TrialGoal, string>;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) return {};
  const lang = resolved.lang;
  return {
    alternates: {
      canonical: `/${lang}/free-trial`,
      languages: {
        ar: "/ar/free-trial",
        en: "/en/free-trial",
      },
    },
  };
}

export default async function FreeTrialPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const resolved = resolveLocale(locale);
  if (resolved === null) notFound();
  const lang = resolved.lang;
  return (
    <TrialLandingView
      title={translate(lang, "trial.lp.title")}
      subtitle={fillTrialDays(translate(lang, "trial.lp.subtitle"))}
      cta={translate(lang, "trial.lp.cta")}
      ctaHref={trialSignupHref(lang)}
      noCard={translate(lang, "trial.lp.noCard")}
      cancelAnytime={translate(lang, "trial.lp.cancelAnytime")}
      bilingual={translate(lang, "trial.lp.bilingual")}
      goalTitle={translate(lang, "trial.lp.goal.title")}
      goals={TRIAL_GOALS.map((goal) => ({
        id: goal,
        label: translate(lang, GOAL_KEY[goal]),
        href: trialSignupHref(lang, goal),
      }))}
      honesty={translate(lang, "trial.lp.honesty")}
      finalCta={translate(lang, "trial.lp.finalCta")}
      visual={<RadarSweep label={translate(lang, "marketing.illustrationLabel")} />}
      login={translate(lang, "marketing.cta.login")}
      loginHref={`/${lang}/login`}
    />
  );
}
