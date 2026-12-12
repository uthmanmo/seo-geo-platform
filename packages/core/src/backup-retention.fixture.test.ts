import { describe, expect, it } from "vitest";
import { planBackupRetentionReviewFixture } from "./backup-retention.fixture.js";

const nowMs = Date.UTC(2026, 11, 12);
const cutoffMs = Date.UTC(2026, 10, 28);
const scope = "fixture-scope";
const row = {
  scope,
  versionId: "candidate",
  completedAtMs: cutoffMs - 1,
  state: "verified" as const,
  held: false,
};
const plan = { scope, nowMs, retentionDays: 14, complete: true, entries: [row] };

describe("offline backup retention review", () => {
  it("lists only verified, unheld archives strictly outside the 14-day fixture cutoff", () => {
    expect(
      planBackupRetentionReviewFixture({
        ...plan,
        entries: [
          row,
          { ...row, versionId: "boundary", completedAtMs: cutoffMs },
          { ...row, versionId: "recent", completedAtMs: cutoffMs + 1 },
          { ...row, versionId: "held", held: true },
          { ...row, versionId: "unverified", state: "unverified" },
        ],
      }),
    ).toEqual({ status: "review_only", versionIds: ["candidate"] });
  });

  it("returns no candidates for partial, duplicate, mixed, invalid, or future evidence", () => {
    for (const input of [
      { ...plan, complete: false },
      { ...plan, entries: [row, { ...row, completedAtMs: cutoffMs }] },
      { ...plan, entries: [row, { ...row, versionId: "different", scope: "wrong" }] },
      { ...plan, entries: [{ ...row, completedAtMs: Number.NaN }] },
      { ...plan, entries: [{ ...row, completedAtMs: nowMs + 1 }] },
      { ...plan, retentionDays: 0 },
      { ...plan, nowMs: Number.NaN },
    ]) {
      expect(planBackupRetentionReviewFixture(input)).toEqual({ status: "blocked" });
    }
  });
});
