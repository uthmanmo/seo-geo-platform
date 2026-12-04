import { describe, expect, it } from "vitest";
import { assertSafeRuntimeRole, unsafeRuntimeRole } from "./db-role";

const safe = { rolsuper: false, rolbypassrls: false, is_owner_member: false };

describe("unsafeRuntimeRole", () => {
  it("accepts a plain login", () => {
    expect(unsafeRuntimeRole(safe)).toBeNull();
  });
  it.each([
    ["superuser", { ...safe, rolsuper: true }],
    ["bypassrls", { ...safe, rolbypassrls: true }],
    ["owner member", { ...safe, is_owner_member: true }],
  ])("refuses a %s", (_n, facts) => {
    expect(unsafeRuntimeRole(facts)).not.toBeNull();
  });
});

describe("assertSafeRuntimeRole", () => {
  it("does nothing outside production and does not even query", async () => {
    let called = false;
    await assertSafeRuntimeRole(() => {
      called = true;
      return Promise.resolve({ rows: [{ ...safe, rolsuper: true }] });
    }, false);
    expect(called).toBe(false);
  });
  it("throws in production for an unsafe login", async () => {
    await expect(
      assertSafeRuntimeRole(() => Promise.resolve({ rows: [{ ...safe, rolsuper: true }] }), true),
    ).rejects.toThrow(/superuser/);
  });
  it("passes in production for a safe login", async () => {
    await expect(
      assertSafeRuntimeRole(() => Promise.resolve({ rows: [safe] }), true),
    ).resolves.toBeUndefined();
  });
  it("throws when the role cannot be read", async () => {
    await expect(
      assertSafeRuntimeRole(() => Promise.resolve({ rows: [] }), true),
    ).rejects.toThrow();
  });
});
