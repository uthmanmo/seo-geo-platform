// Container check. Builds the production image, runs the `release` command against a fresh empty
// database, starts `web` and `worker` from the same image and checks /api/healthz and /api/readyz.
// It needs docker and CI_DATABASE_URL (the postgres container). Without either it says so and
// exits 0, so `pnpm e2e:http` still runs on a machine without docker. CI has both.
// The container uses host networking so it reaches the CI database on loopback. Nothing here sends
// mail or spends money, and the throwaway passwords come from test-roles.ts.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { dirname, join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ciUrl = process.env.CI_DATABASE_URL ?? "";
const hasDocker = spawnSync("docker", ["version"], { stdio: "ignore" }).status === 0;
if (!hasDocker || ciUrl === "") {
  process.stdout.write("e2e-docker: skipped (needs docker and CI_DATABASE_URL)\n");
  process.exit(0);
}

const dbRequire = createRequire(join(root, "packages/db/package.json"));
interface Db {
  connect(): Promise<void>;
  query(sql: string): Promise<{ rows: unknown[] }>;
  end(): Promise<void>;
}
const { Client } = dbRequire("pg") as {
  Client: new (config: Record<string, unknown>) => Db;
};
const { enableTestRoleLogins, TEST_APP_USER_PASSWORD } =
  (await import("../packages/db/src/test-roles.ts")) as {
    enableTestRoleLogins: (client: never) => Promise<void>;
    TEST_APP_USER_PASSWORD: string;
  };

const image = `rasad-e2e:${randomBytes(4).toString("hex")}`;
const dbName = `d_${randomBytes(6).toString("hex")}`;
const ci = new URL(ciUrl);
const host = ci.hostname;
const dbPort = ci.port || "5432";
const urlFor = (user: string, password: string): string =>
  `postgres://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${dbPort}/${dbName}`;
const adminCfg = {
  host,
  port: Number(dbPort),
  user: decodeURIComponent(ci.username),
  password: decodeURIComponent(ci.password),
};
const port = 3800 + Math.floor(Math.random() * 90);
const base = `http://127.0.0.1:${String(port)}`;
const names: string[] = [];
const results: string[] = [];

function check(name: string, ok: boolean, detail = ""): void {
  results.push(`${ok ? "ok  " : "FAIL"} ${name}${ok ? "" : ` ${detail}`}`);
  if (!ok) throw new Error(`${name} ${detail}`);
}

function docker(args: string[], timeoutMs = 600_000): { status: number; out: string } {
  const r = spawnSync("docker", args, { encoding: "utf8", timeout: timeoutMs, cwd: root });
  return { status: r.status ?? 1, out: `${r.stdout}${r.stderr}` };
}

const baseEnv = (): string[] => {
  const pairs: Record<string, string> = {
    NODE_ENV: "test",
    DATABASE_URL: urlFor("app_user", TEST_APP_USER_PASSWORD),
    APP_URL: base,
    AUTH_SECRET: randomBytes(24).toString("hex"),
    ENCRYPTION_KEY_CURRENT: randomBytes(32).toString("base64"),
    EMAIL_FROM: "noreply@example.test",
    LOG_LEVEL: "silent",
    PORT: String(port),
    HOSTNAME: "127.0.0.1",
  };
  return Object.entries(pairs).flatMap(([k, v]) => ["-e", `${k}=${v}`]);
};

let failed: unknown;
try {
  const build = docker(["build", "-t", image, "."], 1_500_000);
  check("image builds", build.status === 0, build.out.slice(-1500));

  const admin = new Client({ ...adminCfg, database: "postgres" });
  await admin.connect();
  await admin.query(`create database ${dbName}`);
  await admin.end();

  const bad = docker(["run", "--rm", image, "nonsense"]);
  check("unknown command is refused with 64", bad.status === 64, String(bad.status));

  const release = docker([
    "run",
    "--rm",
    "--network",
    "host",
    "-e",
    `MIGRATE_DATABASE_URL=${urlFor(adminCfg.user, adminCfg.password)}`,
    "-e",
    "NODE_ENV=production",
    image,
    "release",
  ]);
  check(
    "release runs migrations and queue install",
    release.status === 0,
    release.out.slice(-1500),
  );
  const again = docker([
    "run",
    "--rm",
    "--network",
    "host",
    "-e",
    `MIGRATE_DATABASE_URL=${urlFor(adminCfg.user, adminCfg.password)}`,
    image,
    "release",
  ]);
  check("release is safe to repeat", again.status === 0, again.out.slice(-1500));

  const c = new Client({ ...adminCfg, database: dbName });
  await c.connect();
  await enableTestRoleLogins(c as never);
  const tables = await c.query(
    "select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_name like 'sv\\_%'",
  );
  await c.end();
  check("Z0 tables exist after release", (tables.rows[0] as { n: number }).n > 0);

  const webName = `rasad-web-${randomBytes(3).toString("hex")}`;
  names.push(webName);
  spawn(
    "docker",
    ["run", "--rm", "--name", webName, "--network", "host", ...baseEnv(), image, "web"],
    { stdio: "ignore" },
  );
  const workerName = `rasad-worker-${randomBytes(3).toString("hex")}`;
  names.push(workerName);
  spawn(
    "docker",
    ["run", "--rm", "--name", workerName, "--network", "host", ...baseEnv(), image, "worker"],
    { stdio: "ignore" },
  );

  let up = false;
  for (let i = 0; i < 120 && !up; i += 1) {
    up = await fetch(`${base}/api/healthz`).then(
      (r) => r.ok,
      () => false,
    );
    if (!up) await sleep(500);
  }
  check("web answers /api/healthz in the container", up);
  const ready = await fetch(`${base}/api/readyz`);
  check("web /api/readyz 200 as app_user", ready.status === 200, String(ready.status));
  const login = await fetch(`${base}/en/login`);
  check("web serves a page", login.status === 200, String(login.status));

  await sleep(8000);
  const state = docker(["inspect", "-f", "{{.State.Running}}", workerName]);
  check(
    "worker is still running after 8 seconds",
    state.out.trim() === "true",
    state.out.slice(-300),
  );
} catch (error) {
  failed = error;
} finally {
  for (const n of names) docker(["rm", "-f", n], 60_000);
  docker(["rmi", "-f", image], 60_000);
  const a = new Client({ ...adminCfg, database: "postgres" });
  await a
    .connect()
    .then(() => a.query(`drop database if exists ${dbName} with (force)`))
    .catch(() => undefined);
  await a.end().catch(() => undefined);
}
process.stdout.write(`${results.join("\n")}\n`);
if (failed !== undefined) {
  process.stderr.write(
    `e2e-docker failed: ${failed instanceof Error ? failed.message : "unknown"}\n`,
  );
  process.exit(1);
}
process.stdout.write(`e2e-docker: ${String(results.length)} checks passed\n`);
process.exit(0);
