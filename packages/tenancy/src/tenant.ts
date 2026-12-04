import type pg from "pg";
import { TenantError } from "./errors.js";
import { hasRole, isRole, type Role } from "./roles.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (v: unknown): v is string => typeof v === "string" && UUID.test(v);

/** One transaction. Settings made with set_config(..., true) end with it, so a pooled connection never carries a tenant over. */
export async function withTransaction<T>(
  pool: pg.Pool,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    try {
      const result = await fn(client);
      await client.query("commit");
      return result;
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  } finally {
    client.release();
  }
}

export async function setUser(client: pg.PoolClient, userId: string): Promise<void> {
  await client.query("select set_config('app.user_id', $1, true)", [userId]);
}

export async function setWorkspace(client: pg.PoolClient, workspaceId: string): Promise<void> {
  await client.query("select set_config('app.workspace_id', $1, true)", [workspaceId]);
}

/** Runs fn with only the user set (list my workspaces, accept an invite, create a workspace). */
export async function withUser<T>(
  pool: pg.Pool,
  userId: string,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  if (!isUuid(userId)) throw new TenantError("forbidden");
  return withTransaction(pool, async (client) => {
    await setUser(client, userId);
    return fn(client);
  });
}

/**
 * The central guard. In one transaction: set the user, read the user's own membership, refuse
 * unless the role is at least minRole, then set the workspace and run fn. Every tenant route
 * goes through this (or requireMember for a check without work).
 */
export async function withMember<T>(
  pool: pg.Pool,
  userId: string,
  workspaceId: string,
  minRole: Role,
  fn: (client: pg.PoolClient, role: Role) => Promise<T>,
): Promise<T> {
  if (!isUuid(userId) || !isUuid(workspaceId)) throw new TenantError("forbidden");
  return withTransaction(pool, async (client) => {
    await setUser(client, userId);
    const res = await client.query<{ role: string }>(
      "select role from memberships where workspace_id = $1 and user_id = $2",
      [workspaceId, userId],
    );
    const role = res.rows[0]?.role;
    if (!isRole(role) || !hasRole(role, minRole)) throw new TenantError("forbidden");
    await setWorkspace(client, workspaceId);
    return fn(client, role);
  });
}

export async function requireMember(
  pool: pg.Pool,
  userId: string,
  workspaceId: string,
  minRole: Role,
): Promise<Role> {
  return withMember(pool, userId, workspaceId, minRole, (_client, role) => Promise.resolve(role));
}

/**
 * For system actors with no user (job workers, the reservation expiry job): runs fn with only
 * the workspace set. Never call this from request handling. User work goes through withMember.
 */
export async function withSystemWorkspace<T>(
  pool: pg.Pool,
  workspaceId: string,
  fn: (client: pg.PoolClient) => Promise<T>,
): Promise<T> {
  if (!isUuid(workspaceId)) throw new TenantError("forbidden");
  return withTransaction(pool, async (client) => {
    await setWorkspace(client, workspaceId);
    return fn(client);
  });
}
