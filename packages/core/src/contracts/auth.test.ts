import { describe, expect, it } from "vitest";
import { signupBody, signupIssueKey } from "./auth.js";

describe("signup contract", () => {
  it("keeps 12 characters as the provisional minimum (TO VERIFY)", () => {
    const parsed = signupBody.safeParse({
      name: "Samira",
      email: "samira@example.com",
      password: "short",
      acceptTerms: true,
      locale: "ar",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(signupIssueKey(parsed.error)).toBe("errors.validation.tooShort");
    const accepted = signupBody.safeParse({
      name: "Samira",
      email: "samira@example.com",
      password: "twelvechars!",
      acceptTerms: true,
      locale: "ar",
    });
    expect(accepted.success).toBe(true);
  });
});
