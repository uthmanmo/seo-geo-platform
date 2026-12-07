import { describe, expect, it } from "vitest";
import { trialSignupHref } from "./trial-landing";

describe("trial landing", () => {
  it("builds the sign-up link and has no time limit in it", () => {
    expect(trialSignupHref("ar", "ai")).toBe("/ar/signup?trial=1&goal=ai");
    expect(trialSignupHref("en")).toBe("/en/signup?trial=1");
  });
});
