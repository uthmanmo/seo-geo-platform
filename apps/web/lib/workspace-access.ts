import type { Role } from "@seo-geo/tenancy";

export interface MembershipRow {
  id: string;
  slug: string;
  role: Role;
}

/**
 * Finds the signed-in user's own membership for a slug. Only the user's own list is searched, so a
 * slug that does not exist and a slug the user does not belong to give the same answer (null).
 */
export async function findMembership(
  userId: string,
  slug: string,
  list: (userId: string) => Promise<MembershipRow[]>,
): Promise<MembershipRow | null> {
  try {
    const rows = await list(userId);
    return rows.find((row) => row.slug === slug) ?? null;
  } catch {
    return null;
  }
}
