import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { join } from "node:path";
import pg from "pg";
import { migrate, readMigrations } from "./migrate.js";
import { enableTestRoleLogins } from "./test-roles.js";

// Restore drill (migrations are forward-only, so the rollback plan is fix-forward plus restore).
// Builds a database, migrates it, seeds a little data, dumps it with pg_dump, restores it into a
// new database with pg_restore, then checks schema, data, RLS, grants, functions and triggers.
//
// The dump and restore commands come from the environment so CI can run the pinned postgres:18.7
// image's own pg_dump and pg_restore (a client older than the server refuses to dump):
//   RESTORE_DRILL_ADMIN_URL   superuser URL of the test cluster (throwaway CI credentials)
//   RESTORE_DRILL_DUMP_CMD    command that takes pg_dump arguments and writes the dump to stdout
//   RESTORE_DRILL_RESTORE_CMD command that takes pg_restore arguments and reads the dump from stdin

function required(name: string): string {
  const value = process.env[name];
  if (value === undefined || value === "") throw new Error(`${name} is not set`);
  return value;
}

function run(command: string, args: string[], input?: Buffer): Promise<Buffer> {
  const [bin, ...base] = command.split(" ").filter((p) => p !== "");
  if (bin === undefined) return Promise.reject(new Error("empty command"));
  return new Promise((resolve, reject) => {
    const child = spawn(bin, [...base, ...args], { stdio: ["pipe", "pipe", "pipe"] });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    child.stdout.on("data", (d: Buffer) => out.push(d));
    child.stderr.on("data", (d: Buffer) => err.push(d));
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) resolve(Buffer.concat(out));
      else
        reject(
          new Error(
            `${bin} exited ${String(code)}: ${Buffer.concat(err).toString().slice(0, 2000)}`,
          ),
        );
    });
    child.stdin.on("error", () => undefined);
    child.stdin.end(input);
  });
}

/** CI drill only: complete authentication before giving any bytes to pg_restore. */
async function encryptedRoundTrip(dump: Buffer): Promise<Buffer> {
  const scratch = "/tmp/rasad-scratch";
  await mkdir(scratch, { recursive: true, mode: 0o700 });
  if ((await realpath(scratch)) !== scratch) throw new Error("scratch root must not be a symlink");
  const dir = await mkdtemp(join(scratch, "encrypted-restore-drill-"));
  try {
    const key = join(dir, "key.pem");
    const cert = join(dir, "cert.pem");
    await run("openssl", [
      "req",
      "-x509",
      "-newkey",
      "rsa:2048",
      "-nodes",
      "-days",
      "1",
      "-subj",
      "/CN=RasadSyntheticRestore",
      "-keyout",
      key,
      "-out",
      cert,
    ]);
    const archive = await run(
      "openssl",
      ["cms", "-encrypt", "-binary", "-stream", "-outform", "DER", "-aes-256-gcm", "-recip", cert],
      dump,
    );
    check(archive.length > 0, "synthetic custom-format dump encrypted");
    const decryptArgs = [
      "cms",
      "-decrypt",
      "-binary",
      "-inform",
      "DER",
      "-recip",
      cert,
      "-inkey",
      key,
    ];
    const restored = await run("openssl", decryptArgs, archive);
    check(restored.equals(dump), "authenticated PostgreSQL dump matches source bytes");
    const truncated = await run(
      "openssl",
      decryptArgs,
      archive.subarray(0, archive.length - 1),
    ).then(
      () => false,
      () => true,
    );
    check(truncated, "truncated archive rejected before any restore");
    return restored;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

function check(condition: boolean, message: string): void {
  if (!condition) throw new Error(`restore drill failed: ${message}`);
  console.log(`ok: ${message}`);
}

async function scalar(client: pg.Client, sql: string, params: unknown[] = []): Promise<string> {
  const r = await client.query<{ v: string }>(sql, params);
  return r.rows[0]?.v ?? "";
}

async function main(): Promise<void> {
  const adminUrl = new URL(required("RESTORE_DRILL_ADMIN_URL"));
  const dumpCmd = required("RESTORE_DRILL_DUMP_CMD");
  const restoreCmd = required("RESTORE_DRILL_RESTORE_CMD");
  const suffix = randomBytes(4).toString("hex");
  const source = `drill_src_${suffix}`;
  const target = `drill_dst_${suffix}`;
  const base = {
    host: adminUrl.hostname,
    port: Number(adminUrl.port || "5432"),
    user: decodeURIComponent(adminUrl.username),
    password: decodeURIComponent(adminUrl.password),
  };
  const root = new pg.Client({ ...base, database: "postgres" });
  await root.connect();
  await root.query(`create database ${source}`);
  await root.query(`create database ${target}`);

  const src = new pg.Client({ ...base, database: source });
  await src.connect();
  await migrate(src);
  await enableTestRoleLogins(src);
  const user = (
    await src.query<{ id: string }>(
      "insert into users (email) values ('drill@example.test') returning id",
    )
  ).rows[0]?.id;
  const ws = (
    await src.query<{ id: string }>(
      "insert into workspaces (name, slug, created_by) values ('Drill','drill',$1) returning id",
      [user],
    )
  ).rows[0]?.id;
  await src.query("insert into memberships (workspace_id, user_id, role) values ($1,$2,'owner')", [
    ws,
    user,
  ]);
  const res = (
    await src.query<{ id: string }>(
      "insert into credit_reservations (workspace_id, amount, status, expires_at) values ($1, 30, 'held', now() + interval '1 hour') returning id",
      [ws],
    )
  ).rows[0]?.id;
  await src.query(
    `insert into credit_ledger (workspace_id, kind, amount, reservation_id, idempotency_key) values
       ($1,'grant',100,null,'drill-grant'), ($1,'reserve',-30,$2,'drill-reserve')`,
    [ws, res],
  );
  const balanceBefore = await scalar(src, "select credit_balance($1)::text as v", [ws]);
  const countsSql = `select (select count(*) from users) || '/' || (select count(*) from workspaces) || '/' ||
    (select count(*) from memberships) || '/' || (select count(*) from credit_ledger) || '/' ||
    (select count(*) from credit_reservations) as v`;
  const definersBefore = await scalar(
    src,
    "select count(*)::text as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef",
  );
  const policiesBefore = await scalar(
    src,
    "select count(*)::text as v from pg_policies where schemaname = 'public'",
  );
  const rlsBefore = await scalar(
    src,
    `select count(*)::text as v from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity and c.relforcerowsecurity`,
  );
  const countsBefore = await scalar(src, countsSql);
  await src.end();

  const dumpArgs = ["-h", base.host, "-p", String(base.port), "-U", base.user, "-Fc", "-d", source];
  const dump = await run(dumpCmd, dumpArgs);
  check(dump.length > 0, `pg_dump produced ${String(dump.length)} bytes`);
  const authenticatedDump = await encryptedRoundTrip(dump);
  await run(
    restoreCmd,
    ["-h", base.host, "-p", String(base.port), "-U", base.user, "-d", target, "--exit-on-error"],
    authenticatedDump,
  );
  console.log("pg_restore finished without errors");

  const dst = new pg.Client({ ...base, database: target });
  await dst.connect();
  check((await scalar(dst, countsSql)) === countsBefore, `row counts match (${countsBefore})`);
  check(
    (await scalar(dst, "select credit_balance($1)::text as v", [ws])) === balanceBefore,
    `credit_balance matches (${balanceBefore})`,
  );
  const expectedMigrations = String((await readMigrations()).length);
  check(
    (await scalar(dst, "select count(*)::text as v from migrations_meta.schema_migrations")) ===
      expectedMigrations,
    "migration history restored",
  );
  check(
    (await scalar(
      dst,
      `select count(*)::text as v from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity and c.relforcerowsecurity`,
    )) === rlsBefore,
    `RLS enabled and forced on all ${rlsBefore} RLS tables of the source`,
  );
  check(
    (await scalar(
      dst,
      "select count(*)::text as v from pg_policies where schemaname = 'public'",
    )) === policiesBefore,
    "policy count matches the source",
  );
  check(
    (await scalar(
      dst,
      "select count(*)::text as v from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef",
    )) === definersBefore,
    "SECURITY DEFINER function count matches the source",
  );
  check(
    (await scalar(dst, "select has_table_privilege('app_user', 'users', 'SELECT')::text as v")) ===
      "false",
    "app_user still has no access to users",
  );
  const append = await dst.query("update credit_ledger set amount = amount").then(
    () => "no error",
    (e: unknown) => (e instanceof Error ? e.message : String(e)),
  );
  check(append.includes("append-only"), "append-only trigger survived the restore");
  await dst.end();

  await root.query(`drop database ${source} with (force)`);
  await root.query(`drop database ${target} with (force)`);
  await root.end();
  console.log("restore drill passed");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
