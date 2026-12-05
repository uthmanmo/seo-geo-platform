// Pooler check. Puts PgBouncer in transaction mode with ONE server connection between the app
// login (app_user) and the CI Postgres, then proves the tenant rules still hold: row level security
// context (set_config(..., true) inside a transaction) must not bleed from one client to the next.
// Needs docker and CI_DATABASE_URL, else it skips with exit 0. Run by `pnpm e2e:http`, after the
// container check. The pooler image is third-party (publisher trust UNVERIFIED), pinned by digest.
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const PGBOUNCER_IMAGE =
  "edoburu/pgbouncer:v1.26.1-p0@sha256:488422e38cff912895d0d65d8963fcd306e6ac589a724398b6eb8e294e94d624";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ciUrl = process.env.CI_DATABASE_URL ?? "";
const hasDocker = spawnSync("docker", ["version"], { stdio: "ignore" }).status === 0;
if (!hasDocker || ciUrl === "") {
  process.stdout.write("e2e-pooler: skipped (needs docker and CI_DATABASE_URL)\n");
  process.exit(0);
}

interface Db {
  connect(): Promise<void>;
  query(sql: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>;
  end(): Promise<void>;
}
type Config = object;
const dbRequire = createRequire(join(root, "packages/db/package.json"));
const { Client } = dbRequire("pg") as { Client: new (config: Config) => Db };
const testDb = await import("../packages/db/src/test-db.ts");

const results: string[] = [];
function check(name: string, ok: boolean, detail = ""): void {
  results.push(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) throw new Error(`${name} ${detail}`);
}
const withClient = async <T>(config: Config, fn: (c: Db) => Promise<T>): Promise<T> => {
  const c = new Client(config);
  await c.connect();
  try {
    return await fn(c);
  } finally {
    await c.end();
  }
};

const cluster = await testDb.startTestCluster();
const db = await testDb.createMigratedDatabase(cluster);
const name = `rasad-pgb-${randomBytes(3).toString("hex")}`;
const poolPort = 6400 + Math.floor(Math.random() * 90);
let failed: unknown;
try {
  const ids = { u: randomUUID(), a: randomUUID(), b: randomUUID() };
  await withClient(db.admin, async (c) => {
    await c.query("insert into users (id, email) values ($1, 'pool@example.test')", [ids.u]);
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','pool-a',$3), ($2,'B','pool-b',$3)",
      [ids.a, ids.b, ids.u],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($2,$3,'owner')",
      [ids.a, ids.b, ids.u],
    );
    await c.query(
      "insert into sv_sites (workspace_id, domain, display_name, created_by) values ($1,'a.example.test','A',$3), ($2,'b.example.test','B',$3)",
      [ids.a, ids.b, ids.u],
    );
  });

  const user = db.user as unknown as {
    user: string;
    password: string;
    host: string;
    port: number;
    database: string;
  };
  const dbUrl = `postgres://${encodeURIComponent(user.user)}:${encodeURIComponent(user.password)}@${user.host}:${String(user.port)}/${user.database}`;
  const run = spawnSync(
    "docker",
    [
      "run",
      "-d",
      "--name",
      name,
      "--network",
      "host",
      "-e",
      `DATABASE_URL=${dbUrl}`,
      "-e",
      "POOL_MODE=transaction",
      "-e",
      "DEFAULT_POOL_SIZE=1",
      "-e",
      "MAX_CLIENT_CONN=100",
      "-e",
      "AUTH_TYPE=scram-sha-256",
      "-e",
      `LISTEN_PORT=${String(poolPort)}`,
      PGBOUNCER_IMAGE,
    ],
    { encoding: "utf8", timeout: 300_000 },
  );
  check("pooler container starts", run.status === 0, `${run.stdout}${run.stderr}`.slice(-800));

  const viaPool: Config = {
    host: "127.0.0.1",
    port: poolPort,
    user: user.user,
    password: user.password,
    database: user.database,
  };
  let up = false;
  for (let i = 0; i < 60 && !up; i += 1) {
    up = await withClient(
      viaPool,
      async (c) => (await c.query("select 1")).rows.length === 1,
    ).catch(() => false);
    if (!up) await sleep(500);
  }
  if (!up) {
    const logs = spawnSync("docker", ["logs", "--tail", "30", name], { encoding: "utf8" });
    check("pooler accepts app_user logins", false, `${logs.stdout}${logs.stderr}`.slice(-1200));
  }
  check("pooler accepts app_user logins", up);

  // 40 clients at once, half per workspace, each one transaction with its own context.
  const probe = async (ws: string): Promise<string[]> =>
    withClient(viaPool, async (c) => {
      await c.query("begin");
      await c.query("select set_config('app.workspace_id', $1, true)", [ws]);
      const r = await c.query("select domain::text as d from sv_sites order by domain");
      await c.query("commit");
      return r.rows.map((x) => String(x.d));
    });
  const jobs = Array.from({ length: 40 }, (_, i) => probe(i % 2 === 0 ? ids.a : ids.b));
  const seen = await Promise.all(jobs);
  check(
    "each client sees only its own workspace through the pooler",
    seen.every(
      (rows, i) =>
        rows.length === 1 && rows[0] === (i % 2 === 0 ? "a.example.test" : "b.example.test"),
    ),
    JSON.stringify(seen.slice(0, 4)),
  );

  // Same server connection, next client, no context: must see nothing.
  const bare = await Promise.all(
    Array.from({ length: 10 }, () =>
      withClient(viaPool, async (c) => {
        await c.query("begin");
        const r = await c.query("select count(*)::int as n from sv_sites");
        await c.query("commit");
        return Number(r.rows[0]?.n);
      }),
    ),
  );
  check(
    "a client with no tenant context sees no rows (context does not leak)",
    bare.every((n) => n === 0),
    JSON.stringify(bare),
  );

  // Every tenant transaction ran on at most one real server connection.
  const conns = await withClient(db.admin, async (c) =>
    Number(
      (
        await c.query(
          "select count(*)::int as n from pg_stat_activity where datname = $1 and usename = $2",
          [user.database, user.user],
        )
      ).rows[0]?.n,
    ),
  );
  check("the pooler used one server connection for 50 clients", conns <= 1, String(conns));
} catch (error) {
  failed = error;
} finally {
  spawnSync("docker", ["rm", "-f", name], { timeout: 60_000 });
  await db.drop().catch(() => undefined);
  await cluster.stop().catch(() => undefined);
}
process.stdout.write(`${results.join("\n")}\n`);
if (failed !== undefined) {
  process.stderr.write(
    `e2e-pooler failed: ${failed instanceof Error ? failed.message : "unknown"}\n`,
  );
  process.exit(1);
}
process.stdout.write(`e2e-pooler: ${String(results.length)} checks passed\n`);
process.exit(0);
