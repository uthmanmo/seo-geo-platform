import { describe, expect, it, vi } from "vitest";
import { resolveStaff } from "./staff";

const verified = { userId: "u1", emailVerified: true };

describe("resolveStaff", () => {
  it("is staff only when the database says true for a verified session", async () => {
    const query = vi.fn().mockResolvedValue(true);
    expect(await resolveStaff(verified, query)).toBe(true);
    expect(query).toHaveBeenCalledWith("u1");
  });
  it("requires actual same-session TOTP proof when configured", async () => {
    const query = vi.fn().mockResolvedValue(true);
    expect(await resolveStaff(verified, query, true)).toBe(false);
    expect(query).not.toHaveBeenCalled();
    expect(await resolveStaff({ ...verified, totpVerified: true }, query, true)).toBe(true);
    expect(query).toHaveBeenCalledExactlyOnceWith("u1");
  });
  it("is not staff when the database says false", async () => {
    expect(await resolveStaff(verified, () => Promise.resolve(false))).toBe(false);
  });
  it("never asks the database without a session, and refuses", async () => {
    const query = vi.fn().mockResolvedValue(true);
    expect(await resolveStaff(null, query)).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
  it("refuses an unverified email without asking", async () => {
    const query = vi.fn().mockResolvedValue(true);
    expect(await resolveStaff({ userId: "u1", emailVerified: false }, query)).toBe(false);
    expect(query).not.toHaveBeenCalled();
  });
  it("fails closed when the database errors", async () => {
    expect(await resolveStaff(verified, () => Promise.reject(new Error("down")))).toBe(false);
  });
  it("fails closed on any answer that is not exactly true", async () => {
    const odd = (v: unknown): Promise<boolean> => Promise.resolve(v as boolean);
    expect(await resolveStaff(verified, () => odd("true"))).toBe(false);
    expect(await resolveStaff(verified, () => odd(1))).toBe(false);
    expect(await resolveStaff(verified, () => odd(undefined))).toBe(false);
  });
});
