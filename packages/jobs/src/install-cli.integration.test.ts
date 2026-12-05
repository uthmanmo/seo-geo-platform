import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { pickUrl, runInstall, withOwnerRole } from "./install-cli.js";
import { QUEUES, QUEUE_SCHEMA } from "./queues.js";

let cluster: TestCluster;
let db: TestDatabase;

const urlOf = (c: pg.ClientConfig): string =>
  `postgres://${encodeURIComponent(c.user ?? "")}:${encodeURIComponent(
    typeof c.password === "string" ? c.password : "",
  )}@${c.host ?? "127.0.0.1"}:${String(c.port)}/${c.database ?? ""}`;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

describe("jobs install step", () => {
  it("installs the schema and queues, owned by app_owner even from another login, and is safe to repeat", async () => {
    // The admin login is a superuser, not app_owner: the role startup option must take over.
    const env = { MIGRATE_DATABASE_URL: urlOf(db.admin) };
    await runInstall(env);
    await runInstall(env);
    const admin = new pg.Pool({ ...db.admin, max: 1 });
    try {
      const owner = await admin.query<{ owner: string }>(
        `select pg_get_userbyid(nspowner) as owner from pg_namespace where nspname = $1`,
        [QUEUE_SCHEMA],
      );
      expect(owner.rows[0]?.owner).toBe("app_owner");
      const tables = await admin.query<{ owner: string }>(
        `select distinct pg_get_userbyid(c.relowner) as owner from pg_class c
           join pg_namespace n on n.oid = c.relnamespace where n.nspname = $1 and c.relkind = 'r'`,
        [QUEUE_SCHEMA],
      );
      expect(tables.rows.map((r) => r.owner)).toEqual(["app_owner"]);
      const queues = await admin.query<{ name: string }>(
        `select name from "${QUEUE_SCHEMA}".queue`,
      );
      for (const q of QUEUES) {
        expect(queues.rows.map((r) => r.name)).toEqual(
          expect.arrayContaining([q.name, q.deadLetter]),
        );
      }
    } finally {
      await admin.end();
    }
    // the runtime login can use it (read the queue table), and still cannot create objects there
    const user = new pg.Pool({ ...db.user, max: 1 });
    try {
      const r = await user.query(`select count(*) from "${QUEUE_SCHEMA}".queue`);
      expect(r.rowCount).toBe(1);
      await expect(user.query(`create table "${QUEUE_SCHEMA}".x (a int)`)).rejects.toMatchObject({
        code: "42501",
      });
    } finally {
      await user.end();
    }
  }, 120_000);

  it("takes the owner URL from MIGRATE_DATABASE_URL or DATABASE_URL_DIRECT only, never DATABASE_URL", () => {
    expect(() => pickUrl({ DATABASE_URL: "postgres://u:p@h/db" })).toThrow(/MIGRATE_DATABASE_URL/);
    expect(pickUrl({ DATABASE_URL_DIRECT: "postgres://u:p@h/db" })).toBe("postgres://u:p@h/db");
    expect(
      pickUrl({
        MIGRATE_DATABASE_URL: "postgres://a@h/x",
        DATABASE_URL_DIRECT: "postgres://b@h/y",
      }),
    ).toBe("postgres://a@h/x");
    expect(() => pickUrl({ MIGRATE_DATABASE_URL: "mysql://u@h/db" })).toThrow(/postgres/);
    expect(withOwnerRole("postgres://u:p@h:5432/db")).toContain("options=-c+role%3Dapp_owner");
  });

  it("fails without printing the URL, host, user or password", async () => {
    const url = "postgres://leaky-user:leaky-pass@127.0.0.1:1/leaky-db"; // secret-scan:allow fake test fixture
    const error = await runInstall({ MIGRATE_DATABASE_URL: url }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    for (const part of ["leaky-user", "leaky-pass", "leaky-db", "127.0.0.1"]) {
      expect(message).not.toContain(part);
    }
  }, 60_000);
});
