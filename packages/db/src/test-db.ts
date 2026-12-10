import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import pg, { type ClientConfig } from "pg";
import { startEmbeddedPostgres, type EmbeddedHandle } from "./embedded.js";
import { migrate } from "./migrate.js";
import {
  enableTestRoleLogins,
  TEST_APP_OWNER_PASSWORD,
  TEST_APP_USER_PASSWORD,
} from "./test-roles.js";

// Test helper. If CI_DATABASE_URL is set (the postgres:18.7 container in CI) it is used and is the
// authority. Otherwise an embedded cluster starts (local speed only).

export interface TestCluster {
  admin: ClientConfig;
  source: "ci-container" | "embedded";
  stop(): Promise<void>;
}

export async function startTestCluster(): Promise<TestCluster> {
  const url = process.env.CI_DATABASE_URL;
  if (url !== undefined && url !== "") {
    const u = new URL(url);
    return {
      source: "ci-container",
      admin: {
        host: u.hostname,
        port: Number(u.port || "5432"),
        user: decodeURIComponent(u.username),
        password: decodeURIComponent(u.password),
        database: "postgres",
      },
      stop: () => Promise.resolve(),
    };
  }
  const scratch = "/tmp/rasad-scratch";
  await mkdir(scratch, { recursive: true, mode: 0o700 });
  if ((await realpath(scratch)) !== scratch) throw new Error("Scratch root must not be a symlink");
  const dir = await mkdtemp(join(scratch, "pg-t03-"));
  const handle: EmbeddedHandle = await startEmbeddedPostgres({ dataDir: join(dir, "data") });
  return {
    source: "embedded",
    admin: handle.adminConfig,
    stop: async () => {
      await handle.stop();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

export interface TestDatabase {
  name: string;
  admin: ClientConfig;
  owner: ClientConfig;
  user: ClientConfig;
  drop(): Promise<void>;
}

/** Creates a fresh database, runs every migration, and enables test-only role logins. */
export async function createMigratedDatabase(
  cluster: TestCluster,
  options: { migrations?: string } = {},
): Promise<TestDatabase> {
  const name = `t_${randomBytes(6).toString("hex")}`;
  const root = new pg.Client(cluster.admin);
  await root.connect();
  await root.query(`create database ${name}`);
  await root.end();
  const admin: ClientConfig = { ...cluster.admin, database: name };
  const client = new pg.Client(admin);
  await client.connect();
  await migrate(client, options.migrations);
  await enableTestRoleLogins(client);
  await client.end();
  return {
    name,
    admin,
    owner: {
      ...admin,
      user: "app_owner",
      password: TEST_APP_OWNER_PASSWORD,
    },
    user: { ...admin, user: "app_user", password: TEST_APP_USER_PASSWORD },
    drop: async () => {
      const c = new pg.Client(cluster.admin);
      await c.connect();
      // A pool's end() can resolve before the server has closed its sockets. Dropping with
      // (force) then terminates a client that is still closing, and its FATAL 57P01 reaches no
      // error listener (flaky "Unhandled Errors" in CI). Let the sessions finish first, then
      // keep (force) as the fallback.
      for (let i = 0; i < 40; i += 1) {
        const open = await c.query(
          "select 1 from pg_stat_activity where datname = $1 and pid <> pg_backend_pid()",
          [name],
        );
        if (open.rowCount === 0) break;
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
      await c.query(`drop database if exists ${name} with (force)`);
      await c.end();
    },
  };
}

export async function withClient<T>(
  config: ClientConfig,
  fn: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client(config);
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.end();
  }
}

export interface TenantContext {
  userId?: string;
  workspaceId?: string;
}

/** Runs fn in a transaction with transaction-local settings, like the future withTenant wrapper. */
export async function inTenant<T>(
  client: pg.Client,
  ctx: TenantContext,
  fn: () => Promise<T>,
): Promise<T> {
  await client.query("begin");
  try {
    if (ctx.workspaceId !== undefined) {
      await client.query("select set_config('app.workspace_id', $1, true)", [ctx.workspaceId]);
    }
    if (ctx.userId !== undefined) {
      await client.query("select set_config('app.user_id', $1, true)", [ctx.userId]);
    }
    const result = await fn();
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback");
    throw error;
  }
}
