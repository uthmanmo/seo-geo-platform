export interface RoleFacts {
  rolsuper: boolean;
  rolbypassrls: boolean;
  is_owner_member: boolean;
}

/**
 * Row level security only protects tenants when the app logs in as `app_user`. A superuser, a role
 * with BYPASSRLS, or a member of `app_owner` (which owns the tables) would see every tenant's rows.
 * Returns the reason, or null when the login is safe.
 */
export function unsafeRuntimeRole(facts: RoleFacts): string | null {
  if (facts.rolsuper) return "the database login is a superuser";
  if (facts.rolbypassrls) return "the database login bypasses row level security";
  if (facts.is_owner_member) return "the database login is a member of app_owner";
  return null;
}

/** Exported so the database tests can run the same statement against real roles. */
export const ROLE_FACTS_SQL = `select r.rolsuper, r.rolbypassrls,
       pg_has_role(current_user, 'app_owner', 'member') as is_owner_member
  from pg_roles r where r.rolname = current_user`;

export type Query = (sql: string) => Promise<{ rows: RoleFacts[] }>;

/**
 * Throws when the runtime login is unsafe. Only enforced in production: local development logs in
 * as the cluster superuser on purpose.
 */
export async function assertSafeRuntimeRole(query: Query, enforce: boolean): Promise<void> {
  if (!enforce) return;
  const result = await query(ROLE_FACTS_SQL);
  const row = result.rows[0];
  if (row === undefined) throw new Error("could not read the database login's role");
  const problem = unsafeRuntimeRole(row);
  if (problem !== null) throw new Error(problem);
}
