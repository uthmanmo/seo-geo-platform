import { describe, expect, it } from "vitest";
import { TrialEventError, parseTrialEvent } from "./trial-events.js";

describe("trial events", () => {
  it("accepts an allowlisted event and rejects personal data", () => {
    expect(parseTrialEvent("trial_lp_viewed", { variant: "a", goal: "ai" })).toEqual({
      name: "trial_lp_viewed",
      properties: { variant: "a", goal: "ai" },
    });
    expect(() => parseTrialEvent("trial_lp_viewed", { email: "person@example.com" })).toThrow(
      TrialEventError,
    );
    expect(() => parseTrialEvent("trial_lp_viewed", { nested: { email: "a@b.c" } })).toThrow(
      TrialEventError,
    );
    expect(() => parseTrialEvent("not_an_event", {})).toThrow(TrialEventError);
    expect(() => parseTrialEvent("signup_submitted", { trial: false })).toThrow(TrialEventError);
    expect(parseTrialEvent("trial_ended", { converted: false }).properties.converted).toBe(false);
  });
});
