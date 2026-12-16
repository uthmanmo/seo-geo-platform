import { describe, expect, it } from "vitest";
import { reviewSyntheticRestore } from "./restore-erasure-review.fixture.ts";

const candidate = { scope: "fixture-a", records: Object.freeze(["record-a", "record-b"]) };
const current = { scope: "fixture-a", revision: "current" };
const evidence = { ...current, complete: true, erased: ["record-c"] };
const unverified = { state: "withhold", reason: "unverified_evidence" };

describe("synthetic restore erasure review", () => {
  it("withholds when independent evidence is missing, even if the candidate is empty", () => {
    expect(reviewSyntheticRestore({ candidate, current })).toEqual(unverified);
    expect(reviewSyntheticRestore({ candidate: { ...candidate, records: [] }, current })).toEqual(
      unverified,
    );
  });

  it.each([
    { ...evidence, complete: false },
    { ...evidence, revision: "older" },
    { ...evidence, scope: "fixture-b" },
    { ...evidence, revision: "" },
  ])("withholds when evidence is incomplete, stale, out of scope or unversioned", (proof) => {
    expect(reviewSyntheticRestore({ candidate, current, evidence: proof })).toEqual(unverified);
  });

  it("withholds a candidate from a different scope even with current evidence", () => {
    expect(
      reviewSyntheticRestore({
        candidate: { ...candidate, scope: "fixture-b" },
        current,
        evidence,
      }),
    ).toEqual(unverified);
  });

  it("withholds an older candidate containing a record now covered by erasure", () => {
    expect(
      reviewSyntheticRestore({
        candidate,
        current,
        evidence: { ...evidence, erased: ["record-b"] },
      }),
    ).toEqual({ state: "withhold", reason: "erased_record_present" });
    expect(candidate.records).toEqual(["record-a", "record-b"]);
  });

  it("only offers review when current evidence covers the scope and shows no conflict", () => {
    expect(reviewSyntheticRestore({ candidate, current, evidence })).toEqual({
      state: "review_only",
    });
    expect(
      reviewSyntheticRestore({ candidate, current, evidence: { ...evidence, erased: [] } }),
    ).toEqual({
      state: "review_only",
    });
  });
});
