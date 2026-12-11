import { describe, expect, it } from "vitest";
import { decideOwnershipRecheck, type RecheckInput } from "./site-ownership-recheck.ts";
import type { VerificationFailure } from "./site-verification.ts";

const verifiedAt = new Date("2026-01-01T12:00:00.000Z");
const due = new Date("2026-04-01T12:00:00.000Z");
const check = (overrides: Partial<RecheckInput> = {}) =>
  decideOwnershipRecheck({
    now: () => due,
    site: { id: "site-a", status: "verified", verifiedAt },
    trigger: "periodic",
    ...overrides,
  });

describe("offline site ownership recheck policy", () => {
  it("checks at exactly 90 elapsed days rather than rounding calendar dates", () => {
    expect(check({ now: () => new Date(due.getTime() - 1) })).toBe("skip");
    expect(check()).toBe("check_proof");
    expect(check({ now: () => new Date(due.getTime() + 1) })).toBe("check_proof");
  });

  it("treats a lost-proof signal as reason to check early, not proof of loss", () => {
    expect(check({ now: () => verifiedAt, trigger: "proof_signal" })).toBe("check_proof");
  });

  it.each(["pending", "archived"] as const)("never rechecks a %s site", (status) => {
    expect(check({ site: { id: "site-a", status, verifiedAt }, trigger: "proof_signal" })).toBe(
      "skip",
    );
  });

  it("leaves invalid or future verification data unchanged for investigation", () => {
    expect(check({ site: { id: "site-a", status: "verified", verifiedAt: null } })).toBe(
      "inconclusive",
    );
    expect(check({ now: () => new Date(NaN) })).toBe("inconclusive");
    expect(check({ now: () => new Date(verifiedAt.getTime() - 1) })).toBe("inconclusive");
  });

  it("ignores a result checked against an older verification snapshot", () => {
    expect(
      check({
        result: {
          siteId: "site-a",
          verifiedAt: new Date(0),
          proof: { ok: false, code: "not_found" },
        },
      }),
    ).toBe("check_proof");
  });

  it("does not act on another site's result even when the timestamps match", () => {
    expect(
      check({ result: { siteId: "site-b", verifiedAt, proof: { ok: false, code: "not_found" } } }),
    ).toBe("check_proof");
  });

  it("keeps verified status when proof still matches", () => {
    expect(check({ result: { siteId: "site-a", verifiedAt, proof: { ok: true } } })).toBe(
      "keep_verified",
    );
  });

  it.each(["not_found", "mismatch"] as const)("identifies conclusively lost proof: %s", (code) => {
    expect(check({ result: { siteId: "site-a", verifiedAt, proof: { ok: false, code } } })).toBe(
      "proof_lost",
    );
  });

  it.each<VerificationFailure>([
    "expired",
    "bad_domain",
    "bad_status",
    "redirect_off_domain",
    "fetch_blocked",
    "fetch_failed",
    "dns_failed",
    "page_too_large",
  ])("does not remove verification when the observation is inconclusive: %s", (code) => {
    expect(check({ result: { siteId: "site-a", verifiedAt, proof: { ok: false, code } } })).toBe(
      "inconclusive",
    );
  });
});
