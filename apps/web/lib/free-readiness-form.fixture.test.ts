import { describe, expect, it, vi } from "vitest";
import {
  submitReadinessFormFixture,
  type ReadinessFormFixtureInput,
} from "./free-readiness-form.fixture";

const at = new Date("2026-12-12T00:00:00.000Z");
const input = (check: ReadinessFormFixtureInput["check"]) => ({ url: "example.test", check });

describe("offline one-page readiness form submission", () => {
  it("normalizes the site address and returns an observation, not a score or claim", async () => {
    const check = vi.fn(() =>
      Promise.resolve({ ok: true as const, findingCount: 2, observedAt: at }),
    );
    expect(await submitReadinessFormFixture(input(check))).toEqual({
      ok: true,
      details: "some_findings",
      observedAt: at.toISOString(),
    });
    expect(check).toHaveBeenCalledExactlyOnceWith("https://example.test/");
  });

  it("does not call the checker for invalid input", async () => {
    const check = vi.fn(() =>
      Promise.resolve({ ok: true as const, findingCount: 0, observedAt: at }),
    );
    expect(await submitReadinessFormFixture({ ...input(check), url: "" })).toEqual({
      ok: false,
      reason: "invalid_url",
    });
    expect(check).not.toHaveBeenCalled();
  });

  it.each(["busy", "rate_limited", "unavailable"] as const)(
    "keeps %s distinct from a result",
    async (reason) => {
      expect(
        await submitReadinessFormFixture(input(() => Promise.resolve({ ok: false, reason }))),
      ).toEqual({ ok: false, reason });
    },
  );

  it("returns only the fixed failure shape, even when a checker has extra diagnostic fields", async () => {
    const check = () =>
      Promise.resolve({ ok: false as const, reason: "busy" as const, diagnostic: "fixture-only" });
    expect(await submitReadinessFormFixture(input(check))).toEqual({ ok: false, reason: "busy" });
  });

  it("maps an unexpected checker reason to the generic unavailable outcome", async () => {
    type CheckerResult = Awaited<ReturnType<ReadinessFormFixtureInput["check"]>>;
    const check = () =>
      Promise.resolve({ ok: false, reason: "fixture-detail" } as unknown as CheckerResult);
    expect(await submitReadinessFormFixture(input(check))).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("keeps a measured empty result distinct from a provider error", async () => {
    expect(
      await submitReadinessFormFixture(
        input(() => Promise.resolve({ ok: true, findingCount: 0, observedAt: at })),
      ),
    ).toEqual({ ok: true, details: "no_findings", observedAt: at.toISOString() });
    expect(
      await submitReadinessFormFixture(input(() => Promise.reject(new Error("fixture details")))),
    ).toEqual({ ok: false, reason: "unavailable" });
  });

  it("rejects inconsistent result tallies", async () => {
    expect(
      await submitReadinessFormFixture(
        input(() => Promise.resolve({ ok: true, findingCount: -1, observedAt: at })),
      ),
    ).toEqual({ ok: false, reason: "unavailable" });
  });
});
