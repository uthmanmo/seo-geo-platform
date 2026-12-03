import { describe, expect, it } from "vitest";
import { signupBody, signupIssueKey } from "./auth.js";

describe("signup contract", () => {
  it("requires 12 characters and does not invent a different rule", () => {
    const parsed = signupBody.safeParse({
      name: "Samira",
      email: "samira@example.com",
      password: "short",
      acceptTerms: true,
      locale: "ar",
    });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(signupIssueKey(parsed.error)).toBe("errors.validation.tooShort");
  });
});
