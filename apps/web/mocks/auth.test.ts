import { describe, expect, it } from "vitest";
import { mockLogin, mockSignup } from "./auth";

const signup = {
  name: "Samira",
  email: "samira@example.com",
  password: "a long passphrase",
  acceptTerms: true as const,
  adultConfirmed: true as const,
  locale: "ar" as const,
};

describe("auth mocks", () => {
  it("returns the same verification response when the email already exists", () => {
    expect(mockSignup(signup, "ok")).toEqual(
      mockSignup({ ...signup, email: "taken@example.com" }, "existing"),
    );
  });

  it("does not say which login field was wrong", () => {
    const result = mockLogin({ email: "samira@example.com", password: "nope" }, "invalid");
    expect(result).toEqual({ status: 401, code: "auth.invalid" });
    expect(JSON.stringify(result)).not.toContain("password");
  });

  it("returns a lockout with a retry delay", () => {
    const result = mockLogin({ email: "samira@example.com", password: "nope" }, "locked");
    expect(result.status).toBe(423);
    expect(result.retryAfterSec).toBe(900);
  });
});
