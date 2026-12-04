import { cache } from "react";
import { notFound } from "next/navigation";
import type { Role } from "@seo-geo/tenancy";
import type { WorkspaceRole } from "../mocks/workspace";
import { getSession } from "./session";
import { getWorkspaceService } from "./tenancy-service";
import { findMembership } from "./workspace-access";

export interface WorkspaceContext {
  userId: string;
  workspaceId: string;
  slug: string;
  role: Role;
}

/** The screen kit still names the middle role "editor"; the tenancy package calls it "member". */
export function toScreenRole(role: Role): WorkspaceRole {
  return role === "member" ? "editor" : role;
}

/**
 * The signed-in user's own membership for a slug, read once per request. Anything other than a
 * real membership (no session, other tenant, missing slug, database error) is the same 404.
 */
export const getWorkspaceContext = cache(async (slug: string): Promise<WorkspaceContext> => {
  const session = await getSession();
  if (session === null) notFound();
  const service = getWorkspaceService();
  const row = await findMembership(session.userId, slug, (id) => service.listWorkspaces(id));
  if (row === null) notFound();
  return { userId: session.userId, workspaceId: row.id, slug: row.slug, role: row.role };
});
