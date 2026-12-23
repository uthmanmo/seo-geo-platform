import { getPool } from "./db-pool";
import { getSession, type AppSession } from "./session";

export type StaffQuery = (userId: string) => Promise<boolean>;

/**
 * Pure part. Staff means a verified session whose user is listed in staff_members (migration 0019).
 * No session, an unverified email, a database error, or anything but exactly `true` is "not staff".
 * Nothing in the URL, a cookie other than the session, or a header can make anyone staff.
 */
export async function resolveStaff(
  session: AppSession | null,
  query: StaffQuery,
  requireTotp = false,
): Promise<boolean> {
  if (!session?.emailVerified || (requireTotp && session.totpVerified !== true)) return false;
  try {
    const answer: unknown = await query(session.userId);
    return answer === true;
  } catch {
    return false;
  }
}

async function queryAuthIsStaff(userId: string): Promise<boolean> {
  const result = await getPool().query<{ staff: boolean }>("select auth_is_staff($1) as staff", [
    userId,
  ]);
  return result.rows[0]?.staff === true;
}

/** Keep the staff check and subsequent read bound to the same server-resolved session. */
export async function getStaffSession(): Promise<AppSession | null> {
  const session = await getSession();
  return (await resolveStaff(session, queryAuthIsStaff, process.env.STAFF_REQUIRE_MFA === "true"))
    ? session
    : null;
}

/** True only for the signed-in user of this request when the database says they are staff. */
export async function currentUserIsStaff(): Promise<boolean> {
  return (await getStaffSession()) !== null;
}
