import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { resolve } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readMigrations } from "./migrate.js";
import { pickUrl } from "./migrate-cli.js";
import { startTestCluster, type TestCluster } from "./test-db.js";

const pkgDir = resolve(import.meta.dirname, "..");

function cli(env: Record<string, string>) {
  const r = spawnSync(process.execPath, ["--import", "tsx", "src/migrate-cli.ts"], {
    cwd: pkgDir,
    env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", ...env },
    encoding: "utf8",
  });
  return { code: r.status, out: r.stdout, err: r.stderr };
}

describe("pickUrl", () => {
  it("prefers MIGRATE_DATABASE_URL, falls back to DATABASE_URL_DIRECT, never uses DATABASE_URL", () => {
    expect(
      pickUrl({ MIGRATE_DATABASE_URL: "postgres://a/x", DATABASE_URL_DIRECT: "postgres://b/x" }),
    ).toBe("postgres://a/x");
    expect(pickUrl({ DATABASE_URL_DIRECT: "postgres://b/x" })).toBe("postgres://b/x");
    expect(() => pickUrl({ DATABASE_URL: "postgres://c/x" })).toThrow(/MIGRATE_DATABASE_URL/);
  });

  it("rejects a URL that is not postgres", () => {
    expect(() => pickUrl({ MIGRATE_DATABASE_URL: "mysql://a/x" })).toThrow(/postgres/);
  });
});

describe("db:migrate", () => {
  let cluster: TestCluster;
  let dbName: string;
  let url: string;

  beforeAll(async () => {
    cluster = await startTestCluster();
    dbName = `t_${randomBytes(6).toString("hex")}`;
    const root = new pg.Client(cluster.admin);
    await root.connect();
    await root.query(`create database ${dbName}`);
    await root.end();
    const a = cluster.admin;
    url = `postgres://${encodeURIComponent(a.user ?? "")}:${encodeURIComponent(
      String(a.password ?? ""),
    )}@${a.host ?? "127.0.0.1"}:${String(a.port ?? 5432)}/${dbName}`;
  }, 120_000);

  afterAll(async () => {
    const root = new pg.Client(cluster.admin);
    await root.connect();
    await root.query(`drop database if exists ${dbName} with (force)`);
    await root.end();
    await cluster.stop();
  });

  it("applies every migration once, then has nothing to apply", async () => {
    const files = await readMigrations();
    const first = cli({ MIGRATE_DATABASE_URL: url });
    expect(first.code).toBe(0);
    expect(first.out).toContain(`applied ${files[0]?.name ?? ""}`);
    expect(first.out).toContain(files[files.length - 1]?.name ?? "");
    const second = cli({ MIGRATE_DATABASE_URL: url });
    expect(second.code).toBe(0);
    expect(second.out).toContain("nothing to apply");
    const check = new pg.Client({ connectionString: url });
    await check.connect();
    const rows = await check.query(
      "select count(*)::int as n from migrations_meta.schema_migrations",
    );
    await check.end();
    expect((rows.rows[0] as { n: number }).n).toBe(files.length);
  }, 120_000);

  it("fails with exit 1 and never prints the URL, user or password", () => {
    const secret = "pw-" + randomBytes(6).toString("hex");
    const bad = `postgres://someone:${secret}@127.0.0.1:1/nope`;
    const r = cli({ MIGRATE_DATABASE_URL: bad });
    expect(r.code).toBe(1);
    expect(r.err).toContain("could not connect");
    expect(r.out + r.err).not.toContain(secret);
    expect(r.out + r.err).not.toContain("someone");
  });

  it("fails with exit 1 and names the missing variable when none is set", () => {
    const r = cli({ DATABASE_URL: url });
    expect(r.code).toBe(1);
    expect(r.err).toContain("MIGRATE_DATABASE_URL");
  });
});
