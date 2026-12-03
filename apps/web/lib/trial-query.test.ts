import { describe, expect, it } from "vitest";
import { readTrialQuery } from "./trial-query";

describe("trial signup query", () => {
  it("accepts trial=1 and a known goal, and ignores anything else", () => {
    expect(readTrialQuery("1", "ai")).toEqual({ goal: "ai" });
    expect(readTrialQuery("1", "billing")).toEqual({ goal: null });
    expect(readTrialQuery(undefined, "ai")).toBeNull();
    expect(readTrialQuery("true", "google")).toBeNull();
  });
});
