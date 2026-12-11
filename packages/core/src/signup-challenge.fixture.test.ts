import { describe, expect, it } from "vitest";
import { classifySignupChallengeFixture } from "./signup-challenge.fixture.ts";

const evidence = { verified: true, hostname: "signup.example.test", action: "signup" };
const input = { signupOpen: true, expectedHostname: evidence.hostname, result: evidence };

describe("offline signup challenge evidence", () => {
  it("never bypasses closed signup", () => {
    expect(classifySignupChallengeFixture({ ...input, signupOpen: false })).toBe("closed");
  });

  it("accepts matching fixture evidence only when signup is open", () => {
    expect(classifySignupChallengeFixture(input)).toBe("accepted_fixture");
  });

  it("fails closed on missing challenge or hostname configuration", () => {
    expect(classifySignupChallengeFixture({ ...input, result: null })).toBe("retry");
    expect(classifySignupChallengeFixture({ ...input, expectedHostname: "" })).toBe("retry");
  });

  it.each([{ verified: false }, { hostname: "other.example.test" }, { action: "reset" }])(
    "rejects unverified or wrong-context evidence",
    (patch) => {
      expect(classifySignupChallengeFixture({ ...input, result: { ...evidence, ...patch } })).toBe(
        "retry",
      );
    },
  );
});
