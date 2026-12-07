import pg from "pg";
import { PgBoss, type DatabaseOptions } from "pg-boss";
import { QUEUE_SCHEMA, QUEUES, type QueueSpec } from "./queues.js";

export type ConnectionConfig = pg.PoolConfig;

function toDatabase(config: ConnectionConfig): DatabaseOptions {
  const out: DatabaseOptions = { schema: QUEUE_SCHEMA, max: config.max ?? 4 };
  if (config.connectionString !== undefined) out.connectionString = config.connectionString;
  if (config.host !== undefined) out.host = config.host;
  if (config.port !== undefined) out.port = config.port;
  if (config.database !== undefined) out.database = config.database;
  if (config.user !== undefined) out.user = config.user;
  if (typeof config.password === "string") out.password = config.password;
  return out;
}

function queueOptions(q: QueueSpec) {
  return {
    ...(q.policy === undefined ? {} : { policy: q.policy }),
    deadLetter: q.deadLetter,
    retryLimit: q.retryLimit,
    retryDelay: q.retryDelaySeconds,
    retryBackoff: q.retryBackoff,
    ...(q.retryBackoff ? { retryDelayMax: q.retryDelayMaxSeconds } : {}),
    expireInSeconds: q.expireInSeconds,
  };
}

/** Default reporter: error name and code only, never the message (it can carry a connection string). */
export function reportInstallError(error: unknown): void {
  const e = error as { name?: unknown; code?: unknown } | null;
  const name = typeof e?.name === "string" ? e.name : "Error";
  const code = typeof e?.code === "string" ? ` code=${e.code}` : "";
  process.stderr.write(`install-queues: queue error ${name}${code}\n`);
}

/**
 * Installs or upgrades the pg-boss schema and the queues. Runs with the OWNER role only (migration
 * job, never the running app). Then gives the runtime role exactly what it needs on that schema.
 */
export async function installQueues(
  owner: ConnectionConfig,
  runtimeRole: string,
  specs: readonly QueueSpec[] = QUEUES,
  onError: (error: unknown) => void = reportInstallError,
): Promise<void> {
  if (!/^[a-z_][a-z0-9_]*$/.test(runtimeRole)) throw new Error("invalid runtime role name");
  const boss = new PgBoss({
    ...toDatabase(owner),
    createSchema: false,
    supervise: false,
    schedule: false,
  });
  boss.on("error", (error: unknown) => {
    try {
      onError(error);
    } catch {
      // A failing reporter must not hide the original failure.
    }
  });
  await boss.start();
  try {
    for (const q of specs) {
      await boss.createQueue(q.deadLetter);
      await boss.createQueue(q.name, queueOptions(q));
    }
  } finally {
    await boss.stop({ graceful: true, close: true });
  }
  const pool = new pg.Pool({ ...owner, max: 1 });
  try {
    const s = `"${QUEUE_SCHEMA}"`;
    const r = `"${runtimeRole}"`;
    await pool.query(`grant usage on schema ${s} to ${r}`);
    await pool.query(`grant select, insert, update, delete on all tables in schema ${s} to ${r}`);
    await pool.query(`grant usage, select on all sequences in schema ${s} to ${r}`);
    await pool.query(`grant execute on all functions in schema ${s} to ${r}`);
  } finally {
    await pool.end();
  }
}

/** Runtime instance: never installs or migrates a schema (that needs CREATE, which app_user lacks). */
export function createBoss(
  runtime: ConnectionConfig,
  options: { supervise?: boolean } = {},
): PgBoss {
  const boss = new PgBoss({
    ...toDatabase(runtime),
    migrate: false,
    createSchema: false,
    supervise: options.supervise ?? true,
  });
  return boss;
}
