export const TRIAL_GOALS = ["google", "maps", "ai", "health"] as const;
export type TrialGoal = (typeof TRIAL_GOALS)[number];

export function trialSignupHref(locale: "ar" | "en", goal?: TrialGoal): string {
  const query = goal === undefined ? "trial=1" : `trial=1&goal=${goal}`;
  return `/${locale}/signup?${query}`;
}
