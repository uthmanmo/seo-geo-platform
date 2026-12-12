import { describe, expect, it } from "vitest";
import { evaluateOwnershipLossFixture } from "./ownership-loss-confirmation.fixture.ts";

const hour = 3_600_000;
const verifiedAtMs = Date.UTC(2026, 8, 12);
const base = verifiedAtMs + 90 * 24 * hour;
const proof = { workspaceId: "w1", siteId: "site1", verificationId: "proof1", verifiedAtMs };
const absent = { ...proof, checkId: "attempt1", checkedAtMs: base, outcome: "missing" } as const;
const later = { ...absent, checkId: "attempt2", checkedAtMs: base + 24 * hour };
const assess = (
  ...observations: Parameters<typeof evaluateOwnershipLossFixture>[0]["observations"]
) => evaluateOwnershipLossFixture({ proof, nowMs: base + 72 * hour, observations });

describe("offline ownership loss confirmation", () => {
  it("requires a second distinct miss at least 24 elapsed hours later", () => {
    expect(assess(absent)).toBe("keep_verified");
    expect(assess(absent, { ...later, checkedAtMs: later.checkedAtMs - 1 })).toBe("keep_verified");
    expect(assess(later, absent)).toBe("loss_confirmed");
    expect(assess(absent, { ...later, checkedAtMs: later.checkedAtMs + hour })).toBe(
      "loss_confirmed",
    );
  });

  it("does not count a replay or failed, timed-out or inconclusive checks", () => {
    expect(assess(absent, { ...later, checkId: absent.checkId })).toBe("keep_verified");
    for (const outcome of ["failed", "timeout", "inconclusive"] as const) {
      expect(assess(absent, { ...later, outcome })).toBe("keep_verified");
      expect(
        assess(
          absent,
          { ...later, checkId: "retry", checkedAtMs: base + 12 * hour, outcome },
          later,
        ),
      ).toBe("loss_confirmed");
    }
  });

  it("requires the exact tenant, site, and current accepted verification", () => {
    for (const patch of [
      { workspaceId: "w2" },
      { siteId: "site2" },
      { verificationId: "older" },
      { verifiedAtMs: verifiedAtMs - 1 },
    ]) {
      expect(assess(absent, { ...later, ...patch })).toBe("keep_verified");
    }
  });

  it("does not confirm disappearance across a successful proof check or from future observations", () => {
    expect(
      assess(
        absent,
        { ...later, checkId: "present", checkedAtMs: base + hour, outcome: "present" },
        later,
      ),
    ).toBe("keep_verified");
    expect(assess(absent, { ...later, checkedAtMs: base + 73 * hour })).toBe("keep_verified");
    expect(assess({ ...absent, checkedAtMs: verifiedAtMs - 1 }, later)).toBe("keep_verified");
  });
});
