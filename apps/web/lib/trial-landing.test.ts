import { describe, expect, it } from "vitest";
import { fillTrialDays, trialSignupHref, TRIAL_DAYS } from "./trial-landing";

describe("trial landing", () => {
  it("uses the decided 7-day length and does not invent a balance", () => {
    expect(TRIAL_DAYS).toBe(7);
    expect(fillTrialDays("free for {days} days")).toBe("free for 7 days");
    expect(trialSignupHref("ar", "ai")).toBe("/ar/signup?trial=1&goal=ai");
    expect(trialSignupHref("en")).toBe("/en/signup?trial=1");
  });
});
