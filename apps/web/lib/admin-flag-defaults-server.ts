import { hashToken } from "@seo-geo/auth";
import { cookies } from "next/headers";
import { readAdminFlagDefaults } from "./admin-flag-defaults";
import { getAuthServer } from "./auth-service";
import { getPool } from "./db-pool";
import { resolveSession } from "./session";

/** Keep the server-resolved identity and the token used for the database recheck together. */
export async function loadAdminFlagDefaults() {
  try {
    const { service, cookieName } = getAuthServer();
    const token = (await cookies()).get(cookieName)?.value;
    const session = await resolveSession(token, (value) => service.validateSession(value));
    if (!token || session?.totpVerified !== true) return null;
    const tokenHash = hashToken(token);
    return await readAdminFlagDefaults(session, async (userId) => {
      const result = await getPool().query<{ role: unknown }>(
        "select auth_staff_flag_read_role($1, $2) as role",
        [userId, tokenHash],
      );
      return { userId, role: result.rows[0]?.role };
    });
  } catch {
    return null;
  }
}
