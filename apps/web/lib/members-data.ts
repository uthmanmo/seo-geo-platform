import { TenantError, type NamedMemberSummary, type Role } from "@seo-geo/tenancy";
import { hasRole, isRole } from "@seo-geo/tenancy";

export type MemberError = "forbidden" | "lastOwner" | "generic" | "rateLimited";

/** Maps a service failure to the three messages the page can show. */
export function memberErrorOf(error: unknown): MemberError {
  if (error instanceof TenantError) {
    if (error.code === "last_owner") return "lastOwner";
    if (error.code === "forbidden" || error.code === "validation") return "forbidden";
  }
  return "generic";
}

export function parseMemberError(value: unknown): MemberError | null {
  return value === "forbidden" ||
    value === "lastOwner" ||
    value === "generic" ||
    value === "rateLimited"
    ? value
    : null;
}

export interface MemberRow {
  userId: string;
  displayName: string | null;
  role: Role;
  isSelf: boolean;
  /** Whether the actor is offered role and remove controls for this row. */
  manageable: boolean;
}

/**
 * Rows for the page. Controls are a convenience only: the service and the database policies make
 * the real decision. An admin is not offered controls on an owner, an owner is offered all.
 */
export function toMemberRows(
  members: NamedMemberSummary[],
  actorId: string,
  actorRole: Role,
): MemberRow[] {
  return members.flatMap((m) =>
    isRole(m.role)
      ? [
          {
            userId: m.userId,
            displayName: m.displayName,
            role: m.role,
            isSelf: m.userId === actorId,
            manageable:
              hasRole(actorRole, "admin") &&
              m.userId !== actorId &&
              (m.role !== "owner" || actorRole === "owner"),
          },
        ]
      : [],
  );
}
