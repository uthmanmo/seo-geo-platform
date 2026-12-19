export interface TodayFacts {
  /** Sites that are not archived. */
  siteCount: number;
  memberCount: number;
}

export type TodayStepKey = "account" | "verify" | "workspace" | "site" | "invite";
export type TodayAction = "addSite" | "verifySite" | "invite" | null;

export interface TodayStep {
  key: TodayStepKey;
  done: boolean;
}

/**
 * The setup steps that can be read from real data. Account, email and workspace are always done on
 * a signed-in, verified user inside a workspace. Two-step verification and preferences are left
 * out: nothing in the data says whether they were chosen.
 */
export function todaySteps(facts: TodayFacts): TodayStep[] {
  return [
    { key: "account", done: true },
    { key: "verify", done: true },
    { key: "workspace", done: true },
    { key: "site", done: facts.siteCount > 0 },
    { key: "invite", done: facts.memberCount > 1 },
  ];
}

/** The first undone step that has a next-best-action message. */
export function nextAction(facts: TodayFacts & { hasVerifiedSite: boolean }): TodayAction {
  if (facts.siteCount === 0) return "addSite";
  if (!facts.hasVerifiedSite) return "verifySite";
  if (facts.memberCount <= 1) return "invite";
  return null;
}
