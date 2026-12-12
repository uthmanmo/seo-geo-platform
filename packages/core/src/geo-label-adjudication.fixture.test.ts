import { describe, expect, it } from "vitest";
import { resolveSyntheticMentionLabelFixture } from "./geo-label-adjudication.fixture.js";

const scope = { datasetRevision: "synthetic-v1", caseId: "mention-1" };
const first = { ...scope, reviewerId: "fixture-a", mentioned: true };
const agrees = { ...first, reviewerId: "fixture-b" };
const disagrees = { ...agrees, mentioned: false };
const referee = { ...disagrees, reviewerId: "fixture-c" };
const input = { ...scope, labels: [first, agrees] };

describe("synthetic GEO binary mention labeling", () => {
  it("returns consensus in either order, never as headline evidence", () => {
    const expected = {
      status: "synthetic_resolved",
      mentioned: true,
      basis: "agreement",
      headlineEligible: false,
    };
    expect(resolveSyntheticMentionLabelFixture(input)).toEqual(expected);
    expect(resolveSyntheticMentionLabelFixture({ ...input, labels: [agrees, first] })).toEqual(
      expected,
    );
  });

  it("requires a third independent decision on disagreement and preserves false", () => {
    const split = { ...input, labels: [first, disagrees] };
    expect(resolveSyntheticMentionLabelFixture(split)).toEqual({ status: "needs_adjudication" });
    expect(resolveSyntheticMentionLabelFixture({ ...split, adjudication: referee })).toEqual({
      status: "synthetic_resolved",
      mentioned: false,
      basis: "adjudication",
      headlineEligible: false,
    });
    for (const invalid of [first, disagrees, { ...referee, reviewerId: " fixture-a " }]) {
      expect(resolveSyntheticMentionLabelFixture({ ...split, adjudication: invalid })).toEqual({
        status: "invalid_evidence",
      });
    }
  });

  it("rejects missing, duplicate, cross-case, mixed-revision, and unsolicited adjudication", () => {
    for (const labels of [
      [first],
      [first, first],
      [first, { ...agrees, caseId: "other" }],
      [first, { ...agrees, datasetRevision: "older" }],
    ]) {
      expect(resolveSyntheticMentionLabelFixture({ ...input, labels })).toEqual({
        status: "invalid_evidence",
      });
    }
    expect(resolveSyntheticMentionLabelFixture({ ...input, adjudication: referee })).toEqual({
      status: "invalid_evidence",
    });
    expect(
      resolveSyntheticMentionLabelFixture({
        ...input,
        labels: [first, disagrees],
        adjudication: { ...referee, datasetRevision: "older" },
      }),
    ).toEqual({ status: "invalid_evidence" });
  });
});
