interface SignupChallengeFixtureInput {
  signupOpen: boolean;
  expectedHostname: string;
  result: { verified: boolean; hostname: string; action: string } | null;
}

/** Offline result classification only. Never use as proof that a provider verified a token. */
export function classifySignupChallengeFixture({
  signupOpen,
  expectedHostname,
  result,
}: SignupChallengeFixtureInput): "closed" | "retry" | "accepted_fixture" {
  if (!signupOpen) return "closed";
  if (
    result?.verified !== true ||
    !expectedHostname ||
    result.hostname !== expectedHostname ||
    result.action !== "signup"
  ) {
    return "retry";
  }
  return "accepted_fixture";
}
