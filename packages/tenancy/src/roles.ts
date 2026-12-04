export const ROLES = ["viewer", "member", "admin", "owner"] as const;
export type Role = (typeof ROLES)[number];

const RANK: Record<Role, number> = { viewer: 1, member: 2, admin: 3, owner: 4 };

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** True when `actual` is at least `min`. An unknown actual role never passes. */
export function hasRole(actual: unknown, min: Role): boolean {
  return isRole(actual) && RANK[actual] >= RANK[min];
}

/** Roles an invite may carry. Owners are never invited; ownership moves by role change. */
export const INVITABLE_ROLES = ["viewer", "member", "admin"] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];
export function isInvitableRole(value: unknown): value is InvitableRole {
  return typeof value === "string" && (INVITABLE_ROLES as readonly string[]).includes(value);
}
