import { describe, expect, it } from "vitest";
import { renderWinbackReviewFixture } from "./winback-suppression.fixture.ts";

const expected = { recipientRef: "synthetic-recipient", revision: "current" };
const template = { locale: "ar" as const, appUrl: "https://rasad.example", name: "Fixture" };
const current = { ...expected, permission: "opted_in" as const };

describe("offline win-back suppression", () => {
  it("renders only with one matching current opt-in", () => {
    expect(renderWinbackReviewFixture({ expected, snapshots: [current], template })?.id).toBe(
      "trial-winback",
    );
  });

  it("does not render after opt-out or for missing, unknown, stale, wrong-recipient or ambiguous evidence", () => {
    for (const snapshots of [
      [],
      [{ ...current, permission: "opted_out" as const }],
      [{ ...current, permission: "unknown" as const }],
      [{ ...current, revision: "old" }],
      [{ ...current, recipientRef: "other" }],
      [current, { ...current, permission: "opted_out" as const }],
      [current, current],
    ]) {
      expect(renderWinbackReviewFixture({ expected, snapshots, template })).toBeNull();
    }
  });
});
