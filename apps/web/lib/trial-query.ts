export const TRIAL_GOALS = ["google", "maps", "ai", "health"] as const;
export type TrialGoal = (typeof TRIAL_GOALS)[number];

export interface TrialIntent {
  goal: TrialGoal | null;
}

/** Reads the landing-page query. This does not start a trial. */
export function readTrialQuery(
  trial: string | undefined,
  goal: string | undefined,
): TrialIntent | null {
  if (trial !== "1") return null;
  const known = TRIAL_GOALS.find((item) => item === goal);
  return { goal: known ?? null };
}
