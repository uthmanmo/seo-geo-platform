import { hashToken } from "@seo-geo/auth";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ cookie: vi.fn(), validate: vi.fn(), query: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: () => Promise.resolve({ get: mocks.cookie }) }));
vi.mock("./auth-service", () => ({
  getAuthServer: () => ({ cookieName: "session", service: { validateSession: mocks.validate } }),
}));
vi.mock("./db-pool", () => ({ getPool: () => ({ query: mocks.query }) }));

import { loadAdminFlagDefaults } from "./admin-flag-defaults-server";

const signedIn = { userId: "staff-id", emailVerified: true, totpVerified: true };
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
