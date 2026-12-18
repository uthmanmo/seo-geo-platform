import { describe, expect, it } from "vitest";
import { decideWinbackUnsubscribeFixture } from "./winback-unsubscribe.fixture.ts";

const recipientRef = "fixture-recipient";
const proof = { recipientRef, stream: "trial-winback" };
const request = { method: "POST", fields: [["List-Unsubscribe", "One-Click"] as const] };
const current = { ...proof, revision: "c1", permission: "opted_in" };
const input = { request, verifiedProof: proof, snapshots: [current] };

describe("offline one-click win-back unsubscribe", () => {
  it("prepares a revision-bound suppression proposal for one proven recipient", () => {
    expect(decideWinbackUnsubscribeFixture(input)).toEqual({
      kind: "propose_suppression",
      stream: "trial-winback",
      recipientRef,
      expectedRevision: "c1",
    });
    expect(current.permission).toBe("opted_in");
  });

  it("treats an already suppressed recipient as a no-op", () => {
    expect(
      decideWinbackUnsubscribeFixture({
        ...input,
        snapshots: [{ ...current, permission: "opted_out" }],
      }),
    ).toEqual({ kind: "already_suppressed" });
  });

  it("withholds a proposal when POST confirmation is absent, ambiguous, or not the one-click field", () => {
    for (const candidate of [
      { ...request, method: "GET" },
      { ...request, fields: [] },
      { ...request, fields: [...request.fields, ...request.fields] },
      { ...request, fields: [["List-Unsubscribe", "Other"] as const] },
    ]) {
      expect(decideWinbackUnsubscribeFixture({ ...input, request: candidate })).toEqual({
        kind: "withheld",
      });
    }
  });

  it("withholds a proposal with missing or wrong-scope proof or an unusable snapshot", () => {
    for (const candidate of [
      { ...input, verifiedProof: null },
      { ...input, verifiedProof: { ...proof, stream: "weekly-digest" } },
      { ...input, verifiedProof: { ...proof, recipientRef: "different" } },
      { ...input, snapshots: [] },
      { ...input, snapshots: [current, current] },
      { ...input, snapshots: [{ ...current, stream: "weekly-digest" }] },
      { ...input, snapshots: [{ ...current, revision: "" }] },
      { ...input, snapshots: [{ ...current, permission: "unknown" }] },
    ]) {
      expect(decideWinbackUnsubscribeFixture(candidate)).toEqual({ kind: "withheld" });
    }
  });
});
