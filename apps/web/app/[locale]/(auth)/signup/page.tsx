import { translate } from "@seo-geo/i18n";
import { AuthScreen } from "../../../../components/auth-screen";
import { publicSignupOpen } from "../../../../lib/legal";
import { readTrialQuery, type TrialGoal } from "../../../../lib/trial-query";
import type { AuthScenario } from "../../../../mocks/auth";

const GOAL_KEY = {
  google: "trial.lp.goal.google",
  maps: "trial.lp.goal.maps",
  ai: "trial.lp.goal.ai",
  health: "trial.lp.goal.health",
} as const satisfies Record<TrialGoal, string>;

export default async function SignupPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ scenario?: AuthScenario; trial?: string; goal?: string }>;
}): Promise<React.ReactNode> {
  const { locale } = await params;
  const query = await searchParams;
  const lang = locale === "en" ? "en" : "ar";
  const intent = readTrialQuery(query.trial, query.goal);
  const notice =
    intent === null
      ? undefined
      : intent.goal === null
        ? translate(lang, "trial.lp.cta")
        : translate(lang, GOAL_KEY[intent.goal]);
  return (
    <AuthScreen
      locale={lang}
      mode="signup"
      paused={!publicSignupOpen()}
      {...(query.scenario === undefined ? {} : { scenario: query.scenario })}
      {...(notice === undefined ? {} : { notice })}
    />
  );
}
