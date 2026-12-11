import { describe, expect, it } from "vitest";
import { parseProductMilestone } from "./product-analytics.fixture.ts";

describe("offline product analytics milestones", () => {
  it.each(["account_verified", "site_verified", "first_audit_completed"])(
    "accepts only the exact property-free milestone %s",
    (milestone) => {
      expect(parseProductMilestone({ milestone })).toBe(milestone);
    },
  );

  it.each([
    { milestone: "site_verified", email: "fixture@example.test" },
    { milestone: "site_verified", label: "fixture@example.test" },
    { milestone: "site_verified", ip: "192.0.2.1" },
    { milestone: "site_verified", name: "fixture name" },
    { milestone: "site_verified", userId: "fixture-id" },
    { milestone: { kind: "site_verified" } },
    { milestone: "site_verified\nfixture@example.test" },
    { milestone: "other" },
    "site_verified",
    null,
    [],
  ])("does not accept unknown shapes or personal information", (input) => {
    expect(parseProductMilestone(input)).toBeNull();
  });

  it("does not invoke an accessor or accept hidden extra properties", () => {
    const getter = {
      get milestone() {
        throw new Error("must never run");
      },
    };
    const hidden = { milestone: "site_verified" };
    Object.defineProperty(hidden, "extra", { value: "fixture" });
    expect(parseProductMilestone(getter)).toBeNull();
    expect(parseProductMilestone(hidden)).toBeNull();
  });
});
