import { describe, expect, it } from "vitest";
import { createLocalListingsReviewFixture } from "./listings-review.fixture.js";

const site = { workspaceId: "fixture-a", siteId: "site-a", locationId: "local-1" };
const staff = { workspaceId: site.workspaceId, userId: "staff-a", assignments: [site] };
const observer = { ...staff, userId: "staff-b" };

describe("local review management", () => {
  it("shows the manual checklist only for the assigned workspace, site and location", () => {
    const desk = createLocalListingsReviewFixture(site);
    for (const actor of [
      { ...staff, workspaceId: "fixture-b" },
      { ...staff, assignments: [] },
      { ...staff, assignments: [{ ...site, siteId: "other" }] },
      { ...staff, assignments: [{ ...site, locationId: "other" }] },
    ]) {
      expect(desk.inspect(actor)).toBeNull();
      expect(desk.writeDraft(actor, "thanks")).toBeNull();
      expect(desk.markReviewed(actor, 1)).toBeNull();
    }
    expect(desk.inspect(staff)).toEqual({
      ...site,
      source: "manual_fixture",
      providerVerified: false,
      contact: "mismatch",
      hours: "unchecked",
      draft: null,
    });
    expect(desk.check(staff, { contact: "matches", hours: "mismatch" })).toMatchObject({
      source: "manual_fixture",
      providerVerified: false,
      contact: "matches",
      hours: "mismatch",
    });
  });

  it("reviews only the exact current draft revision and never marks it sent", () => {
    const desk = createLocalListingsReviewFixture(site);
    expect(desk.markReviewed(observer, 1)).toBeNull();
    const first = desk.writeDraft(staff, "thanks");
    expect(first).toMatchObject({ revision: 1, status: "draft", delivery: "not_sent" });
    expect(desk.markReviewed(observer, 1)).toMatchObject({
      revision: 1,
      status: "reviewed",
      delivery: "not_sent",
    });
    const second = desk.writeDraft(staff, "acknowledge");
    expect(second).toMatchObject({ revision: 2, status: "draft", delivery: "not_sent" });
    expect(second?.text).not.toEqual(first?.text);
    expect(desk.markReviewed(observer, 1)).toBeNull();
    expect(desk.inspect(staff)?.draft).toEqual(second);
  });
});
