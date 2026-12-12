import { describe, expect, it, vi } from "vitest";
import {
  createAcceptedProofRecheckFixture,
  createVerifier,
  DNS_LABEL,
  generateToken,
  VALUE_PREFIX,
  type VerifierDeps,
} from "./site-verification.ts";

const token = generateToken();
const evidence = { domain: "example.test", method: "dns_txt" as const, token };
const now = new Date("2026-12-12T00:00:00Z");
const expiresAt = new Date("2026-09-12T00:00:00Z");
const deps = (resolveTxt: VerifierDeps["resolveTxt"]): VerifierDeps => ({
  resolveTxt,
  fetchUrl: () => Promise.reject(new Error("No HTTP in this fixture")),
});

describe("offline check of a previously accepted proof", () => {
  it("keeps an expired manual submission closed but checks the accepted proof fixture", async () => {
    const lookup = vi.fn(() => Promise.resolve([[VALUE_PREFIX + token]]));
    const injected = deps(lookup);
    await expect(createVerifier(injected)({ ...evidence, now, expiresAt })).resolves.toEqual({
      ok: false,
      code: "expired",
    });
    expect(lookup).not.toHaveBeenCalled();
    await expect(createAcceptedProofRecheckFixture(injected)(evidence)).resolves.toEqual({
      ok: true,
    });
    expect(lookup).toHaveBeenCalledExactlyOnceWith(`${DNS_LABEL}.example.test`);
  });

  it("keeps removed, changed and unavailable evidence distinct", async () => {
    await expect(
      createAcceptedProofRecheckFixture(deps(() => Promise.resolve([])))(evidence),
    ).resolves.toEqual({ ok: false, code: "not_found" });
    await expect(
      createAcceptedProofRecheckFixture(deps(() => Promise.resolve([["unrelated"]])))(evidence),
    ).resolves.toEqual({ ok: false, code: "mismatch" });
    await expect(
      createAcceptedProofRecheckFixture(deps(() => Promise.reject(new Error("fixture timeout"))))(
        evidence,
      ),
    ).resolves.toEqual({ ok: false, code: "dns_failed" });
  });
});
