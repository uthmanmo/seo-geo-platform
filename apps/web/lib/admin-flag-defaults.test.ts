import { flags } from "@seo-geo/core";
import { describe, expect, it, vi } from "vitest";
import { readAdminFlagDefaults } from "./admin-flag-defaults";

const session = { userId: "fixture-staff", emailVerified: true };

function reader(role: unknown, userId = session.userId) {
  return vi.fn(() => Promise.resolve({ userId, role }));
}

describe("read-only feature flag defaults contract", () => {
  it.each(["super_admin", "ops_admin", "analyst", "security_officer"])(
    "returns only source defaults for %s",
    async (role) => {
      const lookup = reader(role);
      expect(await readAdminFlagDefaults(session, lookup)).toEqual({
        source: "code_defaults",
        flags: [
          { name: "geo", defaultEnabled: flags.geo },
          { name: "reports", defaultEnabled: flags.reports },
          { name: "freeTools", defaultEnabled: flags.freeTools },
          { name: "gscConnect", defaultEnabled: flags.gscConnect },
          { name: "ga4Connect", defaultEnabled: flags.ga4Connect },
        ],
      });
      expect(lookup).toHaveBeenCalledExactlyOnceWith(session.userId);
    },
  );

  it.each(["support", "billing_ops", "content_editor", "localization_mgr", "unknown", true, null])(
    "withholds values for an unpermitted or unknown role (%s)",
    async (role) => {
      expect(await readAdminFlagDefaults(session, reader(role))).toBeNull();
    },
  );

  it("avoids even a role lookup without a verified session", async () => {
    const lookup = reader("super_admin");
    expect(await readAdminFlagDefaults(null, lookup)).toBeNull();
    expect(await readAdminFlagDefaults({ ...session, emailVerified: false }, lookup)).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("rejects an assignment for another user or a missing assignment", async () => {
    expect(await readAdminFlagDefaults(session, reader("super_admin", "other"))).toBeNull();
    expect(await readAdminFlagDefaults(session, () => Promise.resolve(null))).toBeNull();
  });

  it("fails closed if role lookup fails", async () => {
    const lookup = vi.fn().mockRejectedValue(new Error("fixture lookup unavailable"));
    expect(await readAdminFlagDefaults(session, lookup)).toBeNull();
  });
});
