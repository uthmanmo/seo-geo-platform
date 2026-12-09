// Kill switch for real AI calls. Default false: only the exact string "true" turns it on.
// Slice 1 has no real engine, so nothing reads this yet except the tests and the fake's guard.

export function isAiVisibilityLiveEnabled(
  env: Readonly<Record<string, string | undefined>>,
): boolean {
  return env.AI_VISIBILITY_LIVE_ENABLED === "true";
}
