import { describe, expect, it } from "vitest";
import { signupBody, signupIssueKey } from "./auth.ts";

describe("signup contract", () => {
  it("keeps 12 characters as the provisional minimum (TO VERIFY)", () => {
    const parsed = signupBody.safeParse({
      name: "Samira",
      email: "samira@example.com",
      password: "short",
      acceptTerms: true,
      adultConfirmed: true,
      locale: "ar",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(signupIssueKey(parsed.error)).toBe("errors.validation.tooShort");
    const accepted = signupBody.safeParse({
      name: "Samira",
      email: "samira@example.com",
      password: "twelvechars!",
      acceptTerms: true,
      adultConfirmed: true,
      locale: "ar",
    });
    expect(accepted.success).toBe(true);
  });

  it("requires the 18 or older confirmation (owner decision, Dec 8)", () => {
    const parsed = signupBody.safeParse({
      name: "Samira",
      email: "samira@example.com",
      password: "twelvechars!",
      acceptTerms: true,
      adultConfirmed: false,
      locale: "en",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(signupIssueKey(parsed.error)).toBe("errors.validation.required");
  });
});
