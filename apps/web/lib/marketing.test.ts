import { describe, expect, it } from "vitest";
import { marketingSignupHref } from "./marketing";

describe("marketing home", () => {
  it("sends both calls to action to signup on this origin when sign-up is open", () => {
    expect(marketingSignupHref("ar", true)).toBe("/ar/signup");
    expect(marketingSignupHref("en", true)).toBe("/en/signup");
  });
  it("sends the call to action to login while public sign-up is closed", () => {
    expect(marketingSignupHref("ar", false)).toBe("/ar/login");
    expect(marketingSignupHref("en", false)).toBe("/en/login");
  });
});
