import { hashToken } from "@seo-geo/auth";
import { cookies } from "next/headers";
import { readAdminFlagDefaults } from "./admin-flag-defaults";
import { getAuthServer } from "./auth-service";
import { getPool } from "./db-pool";
import { resolveSession, type AppSession } from "./session";

function verifiedTotp(
  session: AppSession | null,
): session is AppSession & { emailVerified: true; totpVerified: true } {
  return session?.emailVerified === true && session.totpVerified === true;
}

function readForSession(session: AppSession | null, token: string | undefined) {
  if (!token || !verifiedTotp(session)) return Promise.resolve(null);
  const tokenHash = hashToken(token);
  return readAdminFlagDefaults(session, async (userId) => {
    const result = await getPool().query<{ role: unknown }>(
      "select auth_staff_flag_read_role($1, $2) as role",
      [userId, tokenHash],
    );
    return { userId, role: result.rows[0]?.role };
  });
}

/** The direct page always resolves its own authenticated session before reading Flags. */
export async function loadAdminFlagDefaults() {
  try {
    const { service, cookieName } = getAuthServer();
    const token = (await cookies()).get(cookieName)?.value;
    const session = await resolveSession(token, (value) => service.validateSession(value));
    return await readForSession(session, token);
  } catch {
    return null;
  }
}

/** Admin menu hint only. Use the server-resolved staff session and the same database boundary. */
export async function canReadAdminFlagDefaults(session: AppSession): Promise<boolean> {
  if (!verifiedTotp(session)) return false;
  try {
    const { cookieName } = getAuthServer();
    const token = (await cookies()).get(cookieName)?.value;
    return (await readForSession(session, token)) !== null;
  } catch {
    return false;
  }
}
