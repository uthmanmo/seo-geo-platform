import { hashToken } from "@seo-geo/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookie: vi.fn(), validate: vi.fn(), query: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => Promise.resolve({ get: mocks.cookie }) }));
vi.mock("./auth-service", () => ({
  getAuthServer: () => ({ cookieName: "session", service: { validateSession: mocks.validate } }),
}));
vi.mock("./db-pool", () => ({ getPool: () => ({ query: mocks.query }) }));

import { canReadAdminFlagDefaults, loadAdminFlagDefaults } from "./admin-flag-defaults-server";

const signedIn = { userId: "staff-id", emailVerified: true, totpVerified: true as const };
const token = "synthetic-session";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.cookie.mockReturnValue({ value: token });
  mocks.validate.mockResolvedValue(signedIn);
  mocks.query.mockResolvedValue({ rows: [{ role: "analyst" }] });
});

describe("staff Flags session binding", () => {
  it("uses one validated cookie, checks the same user and exact hashed session, and returns five code defaults", async () => {
    const result = await loadAdminFlagDefaults();
    expect(mocks.cookie).toHaveBeenCalledExactlyOnceWith("session");
    expect(mocks.validate).toHaveBeenCalledExactlyOnceWith(token);
    expect(mocks.query).toHaveBeenCalledExactlyOnceWith(
      "select auth_staff_flag_read_role($1, $2) as role",
      [signedIn.userId, hashToken(token)],
    );
    expect(result?.source).toBe("code_defaults");
    expect(result?.flags).toHaveLength(5);
  });

  it.each([null, { ...signedIn, totpVerified: undefined }, { ...signedIn, emailVerified: false }])(
    "skips the role query without current verified proof (%j)",
    async (session) => {
      mocks.validate.mockResolvedValue(session);
      expect(await loadAdminFlagDefaults()).toBeNull();
      expect(mocks.query).not.toHaveBeenCalled();
    },
  );

  it("fails closed for missing membership, an unapproved role or an unavailable lookup", async () => {
    mocks.query.mockResolvedValueOnce({ rows: [{ role: null }] });
    mocks.query.mockResolvedValueOnce({ rows: [{ role: "unsupported" }] });
    mocks.query.mockRejectedValueOnce(new Error("fixture database unavailable"));
    expect(await loadAdminFlagDefaults()).toBeNull();
    expect(await loadAdminFlagDefaults()).toBeNull();
    expect(await loadAdminFlagDefaults()).toBeNull();
  });
});

describe("Flags link authority", () => {
  it("rechecks the existing staff session against its exact cookie and returns only a boolean", async () => {
    expect(await canReadAdminFlagDefaults(signedIn)).toBe(true);
    expect(mocks.validate).not.toHaveBeenCalled();
    expect(mocks.query).toHaveBeenCalledExactlyOnceWith(
      "select auth_staff_flag_read_role($1, $2) as role",
      [signedIn.userId, hashToken(token)],
    );
  });

  it.each([
    { userId: signedIn.userId, emailVerified: true },
    { ...signedIn, emailVerified: false },
  ])("does not attempt access checks on a session without verified TOTP", async (session) => {
    expect(await canReadAdminFlagDefaults(session)).toBe(false);
    expect(mocks.cookie).not.toHaveBeenCalled();
    expect(mocks.query).not.toHaveBeenCalled();
  });

  it("fails closed without a cookie, an exact role or an available database", async () => {
    mocks.cookie.mockReturnValueOnce(undefined);
    expect(await canReadAdminFlagDefaults(signedIn)).toBe(false);
    expect(mocks.query).not.toHaveBeenCalled();
    mocks.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ role: "unsupported" }] })
      .mockRejectedValueOnce(new Error("fixture unavailable"));
    expect(await canReadAdminFlagDefaults(signedIn)).toBe(false);
    expect(await canReadAdminFlagDefaults(signedIn)).toBe(false);
    expect(await canReadAdminFlagDefaults(signedIn)).toBe(false);
  });
});
