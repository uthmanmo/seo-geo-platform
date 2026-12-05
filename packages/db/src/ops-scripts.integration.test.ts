import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

const ops = resolve(import.meta.dirname, "../../../scripts/ops");
let cluster: TestCluster;
let db: TestDatabase;
let dir: string;

const urlOf = (c: pg.ClientConfig, database?: string): string =>
  `postgres://${encodeURIComponent(c.user ?? "")}:${encodeURIComponent(
    typeof c.password === "string" ? c.password : "",
  )}@${c.host ?? "127.0.0.1"}:${String(c.port)}/${database ?? c.database ?? ""}`;

function sh(script: string, args: string[], env: Record<string, string>) {
  return spawnSync("bash", [join(ops, script), ...args], {
    env: { PATH: process.env.PATH ?? "", HOME: dir, ...env },
    encoding: "utf8",
  });
}

function clientMajor(): number {
  const r = spawnSync("pg_dump", ["--version"], { encoding: "utf8" });
  return Number(/(\d+)(\.\d+)?\s/.exec(r.stdout.replace("pg_dump (PostgreSQL)", ""))?.[1] ?? "0");
}

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  dir = mkdtempSync(join(tmpdir(), "ops-"));
}, 120_000);
afterAll(async () => {
  rmSync(dir, { recursive: true, force: true });
  await db.drop();
  await cluster.stop();
});

describe("backup and restore scripts: guards", () => {
  it("backup refuses without a URL and writes nothing", () => {
    const r = sh("backup.sh", [], { BACKUP_DIR: join(dir, "b0") });
    expect(r.status).toBe(2);
    expect(r.stderr).toContain("set BACKUP_DATABASE_URL");
  });

  it("backup failure never prints the URL, host, user or password and leaves no file", () => {
    const url = "postgres://leaky-user:leaky-pass@127.0.0.1:1/leaky-db"; // secret-scan:allow fake test fixture
    const out = join(dir, "b1");
    const r = sh("backup.sh", [], { BACKUP_DATABASE_URL: url, BACKUP_DIR: out });
    expect(r.status).not.toBe(0);
    for (const part of ["leaky-user", "leaky-pass", "leaky-db"]) {
      expect(r.stderr + r.stdout).not.toContain(part);
    }
    expect(existsSync(out) ? readdirSync(out) : []).toEqual([]);
  });

  it("restore refuses without a file, without a URL, without the typed confirmation, and into a non-empty database", () => {
    const dump = join(dir, "x.dump");
    writeFileSync(dump, "not a dump");
    const url = urlOf(db.admin, db.name);
    expect(sh("restore.sh", [], { RESTORE_DATABASE_URL: url }).status).toBe(2);
    expect(sh("restore.sh", [dump], {}).status).toBe(2);
    expect(sh("restore.sh", [dump], { RESTORE_DATABASE_URL: url }).status).toBe(5);
    expect(
      sh("restore.sh", [dump], { RESTORE_DATABASE_URL: url, RESTORE_CONFIRM: "wrong" }).status,
    ).toBe(5);
    const r = sh("restore.sh", [dump], { RESTORE_DATABASE_URL: url, RESTORE_CONFIRM: db.name });
    expect(r.status).toBe(6); // the migrated database has tables: nothing is touched
    expect(r.stderr).toContain("not empty");
  });
});

// pg_dump must be the same major version as the server or newer. The CI restore drill covers the
// pinned postgres:18.7 client; this runs the scripts end to end only where the local client is new enough.
describe.skipIf(clientMajor() < 18)("backup and restore scripts: round trip", () => {
  it("dumps to a new file, never overwrites, and restores into an empty database", async () => {
    const out = join(dir, "b2");
    const b = sh("backup.sh", [], {
      BACKUP_DATABASE_URL: urlOf(db.admin, db.name),
      BACKUP_DIR: out,
    });
    expect(b.status).toBe(0);
    const file = b.stdout.trim();
    expect(existsSync(file)).toBe(true);
    const { default: pgLib } = await import("pg");
    const admin = new pgLib.Client({ ...db.admin, database: "postgres" });
    await admin.connect();
    const target = `${db.name}_restored`;
    try {
      await admin.query(`create database "${target}"`);
      const r = sh("restore.sh", [file], {
        RESTORE_DATABASE_URL: urlOf(db.admin, target),
        RESTORE_CONFIRM: target,
      });
      expect(r.status).toBe(0);
    } finally {
      await admin.query(`drop database if exists "${target}"`);
      await admin.end();
    }
  }, 120_000);
});
