import { describe, expect, it } from "vitest";
import { nextAction, todaySteps } from "./today-view";

describe("today view", () => {
  it("a new workspace needs a site first", () => {
    const facts = { siteCount: 0, memberCount: 1 };
    expect(nextAction({ ...facts, hasVerifiedSite: facts.siteCount > 0 })).toBe("addSite");
    expect(todaySteps(facts).filter((s) => s.done)).toHaveLength(3);
  });

  it("prioritizes site ownership until at least one site is verified", () => {
    expect(nextAction({ siteCount: 2, memberCount: 1, hasVerifiedSite: false })).toBe("verifySite");
  });
  it("with a site and no teammate the next action is to invite", () => {
    const facts = { siteCount: 2, memberCount: 1 };
    expect(nextAction({ ...facts, hasVerifiedSite: facts.siteCount > 0 })).toBe("invite");
    expect(todaySteps(facts).find((s) => s.key === "site")?.done).toBe(true);
    expect(todaySteps(facts).find((s) => s.key === "invite")?.done).toBe(false);
  });

  it("with a site and a teammate everything is done and there is no action", () => {
    const facts = { siteCount: 1, memberCount: 3 };
    expect(nextAction({ ...facts, hasVerifiedSite: facts.siteCount > 0 })).toBeNull();
    expect(todaySteps(facts).every((s) => s.done)).toBe(true);
  });
});
