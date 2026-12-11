import { describe, expect, it } from "vitest";
import { planErasureReview } from "./erasure-intake.fixture.ts";

const actor = { accountId: "fixture-owner", recentlyConfirmed: true };
const input = { actor, requestedAccountId: "fixture-owner" };

describe("offline erasure review intake", () => {
  it("proposes review only for the confirmed account holder", () => {
    expect(planErasureReview(input)).toEqual({ action: "propose_review_only" });
  });

  it("rejects anonymous, stale-confirmation and cross-account requests identically", () => {
    expect(planErasureReview({ ...input, actor: null })).toEqual({ action: "deny" });
    expect(planErasureReview({ ...input, actor: { ...actor, recentlyConfirmed: false } })).toEqual({
      action: "deny",
    });
    expect(planErasureReview({ ...input, requestedAccountId: "another-account" })).toEqual({
      action: "deny",
    });
  });

  it("returns the same review for an exact-account replay", () => {
    const existing = { accountId: actor.accountId, reviewId: "fixture-review" };
    expect(planErasureReview({ ...input, existing })).toEqual({
      action: "reuse_review",
      reviewId: "fixture-review",
    });
    expect(planErasureReview({ ...input, existing })).toEqual({
      action: "reuse_review",
      reviewId: "fixture-review",
    });
  });

  it("never leaks a wrong account's review or accepts a missing review id", () => {
    expect(
      planErasureReview({
        ...input,
        existing: { accountId: "another-account", reviewId: "other-review" },
      }),
    ).toEqual({ action: "deny" });
    expect(
      planErasureReview({ ...input, existing: { accountId: actor.accountId, reviewId: "" } }),
    ).toEqual({ action: "deny" });
  });
});
