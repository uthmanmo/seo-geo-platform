import { describe, expect, it } from "vitest";
import { marketingSignupHref } from "./marketing";

describe("marketing home", () => {
  it("sends both calls to action to signup on this origin", () => {
    expect(marketingSignupHref("ar")).toBe("/ar/signup");
    expect(marketingSignupHref("en")).toBe("/en/signup");
  });
});
