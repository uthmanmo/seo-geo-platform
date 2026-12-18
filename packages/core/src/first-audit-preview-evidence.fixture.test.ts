import { describe, expect, it } from "vitest";
import { reviewPreviewEvidenceFixture } from "./first-audit-preview-evidence.fixture.ts";

const candidate = { buildRef: "fictional-build", environmentRef: "fictional-isolated-preview" };
const receipts = [
  { check: "owner_access", source: "hosting_boundary" },
  { check: "signed_out_denial", source: "hosting_boundary" },
  { check: "database_readiness", source: "application" },
  { check: "signed_in_path", source: "application" },
].map((entry) => ({ ...candidate, ...entry, outcome: "passed" }));

function review(entries = receipts) {
  return reviewPreviewEvidenceFixture(candidate, entries);
}

describe("offline first-audit preview evidence review", () => {
  it("finds a complete synthetic set ready for human review, not authorization", () => {
    expect(review()).toEqual({ kind: "complete_for_review" });
  });

  it("does not treat a passed CI check or an app redirect as hosting evidence", () => {
    const entries = receipts.map((r) => {
      if (r.check === "signed_out_denial") return { ...r, source: "application" };
      if (r.check === "database_readiness") return { ...r, source: "ci" };
      return r;
    });
    expect(review(entries)).toEqual({
      kind: "incomplete",
      unverified: ["signed_out_denial", "database_readiness"],
    });
  });

  it("never combines evidence from another build or environment", () => {
    const entries = receipts.map((r) => {
      if (r.check === "owner_access") return { ...r, buildRef: "other-build" };
      if (r.check === "signed_in_path") return { ...r, environmentRef: "other-preview" };
      return r;
    });
    expect(review(entries)).toEqual({
      kind: "incomplete",
      unverified: ["owner_access", "signed_in_path"],
    });
  });

  it("leaves missing, failed, or ambiguous checks unverified rather than cherry-picking", () => {
    const entries = [
      ...receipts.filter((r) => r.check !== "signed_in_path"),
      { ...candidate, check: "owner_access", source: "hosting_boundary", outcome: "failed" },
    ].map((r) => (r.check === "database_readiness" ? { ...r, outcome: "failed" } : r));
    expect(review(entries)).toEqual({
      kind: "incomplete",
      unverified: ["owner_access", "database_readiness", "signed_in_path"],
    });
  });
});
