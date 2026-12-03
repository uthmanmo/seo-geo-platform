export const TRIAL_DAYS = 7;

export const TRIAL_GOALS = ["google", "maps", "ai", "health"] as const;
export type TrialGoal = (typeof TRIAL_GOALS)[number];

/** Othman decided the trial length. Other trial limits stay proposed and are not shown here. */
export function fillTrialDays(template: string): string {
  return template.replaceAll("{days}", String(TRIAL_DAYS));
}

export function trialSignupHref(locale: "ar" | "en", goal?: TrialGoal): string {
  const query = goal === undefined ? "trial=1" : `trial=1&goal=${goal}`;
  return `/${locale}/signup?${query}`;
}
