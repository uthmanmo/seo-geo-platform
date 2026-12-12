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
      expect(desk.markReviewed(actor, Symbol())).toBeNull();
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
    expect(desk.markReviewed(observer, Symbol())).toBeNull();
    const first = desk.writeDraft(staff, "thanks");
    expect(first).toMatchObject({ revision: 1, status: "draft", delivery: "not_sent" });
    if (!first) throw new Error("Expected a fictional draft");
    expect(desk.markReviewed(observer, first.reviewTarget)).toMatchObject({
      revision: 1,
      status: "reviewed",
      delivery: "not_sent",
    });
    const second = desk.writeDraft(staff, "acknowledge");
    expect(second).toMatchObject({ revision: 2, status: "draft", delivery: "not_sent" });
    expect(second?.text).not.toEqual(first.text);
    expect(desk.markReviewed(observer, first.reviewTarget)).toBeNull();
    expect(desk.inspect(staff)?.draft).toEqual(second);
  });
});

it("does not treat the same revision number from another location or desk as the same draft", () => {
  const otherSite = { ...site, locationId: "local-2" };
  const reviewer = { ...observer, assignments: [site, otherSite] };
  const firstDesk = createLocalListingsReviewFixture(site);
  const secondDesk = createLocalListingsReviewFixture(otherSite);
  const recreatedDesk = createLocalListingsReviewFixture(site);
  const first = firstDesk.writeDraft(reviewer, "thanks");
  const second = secondDesk.writeDraft(reviewer, "thanks");
  expect(first?.revision).toBe(1);
  expect(second?.revision).toBe(1);
  if (!first || !second) throw new Error("Expected two fictional drafts");
  expect(secondDesk.markReviewed(reviewer, first.reviewTarget)).toBeNull();
  recreatedDesk.writeDraft(reviewer, "thanks");
  expect(recreatedDesk.markReviewed(reviewer, first.reviewTarget)).toBeNull();
  expect(secondDesk.inspect(reviewer)?.draft?.status).toBe("draft");
  expect(secondDesk.markReviewed(reviewer, second.reviewTarget)?.status).toBe("reviewed");
});
