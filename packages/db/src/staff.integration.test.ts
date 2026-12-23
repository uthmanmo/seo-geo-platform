import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// G1: staff is a row in staff_members, read only through auth_is_staff. Negative tests first: the
// app login can neither read the table, nor add, change or remove a row, nor make itself staff.

let cluster: TestCluster;
let db: TestDatabase;
const ids = {
  staff: randomUUID(),
  plain: randomUUID(),
  disabled: randomUUID(),
  unverified: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    const add = (id: string, name: string, verified: boolean, disabled: boolean) =>
      c.query(
        `insert into users (id, email, email_verified_at, is_disabled)
         values ($1, $2, case when $3 then now() end, $4)`,
        [id, `${name}@example.test`, verified, disabled],
      );
    await add(ids.staff, "staff", true, false);
    await add(ids.plain, "plain", true, false);
    await add(ids.disabled, "disabled", true, true);
    await add(ids.unverified, "unverified", false, false);
    for (const id of [ids.staff, ids.disabled, ids.unverified]) {
      await c.query("insert into staff_members (user_id, note) values ($1, 'test fixture')", [id]);
    }
  });
}, 120_000);
afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return (error as { code?: string }).code ?? "error";
  }
}
const isStaff = (id: string | null) =>
  withClient(db.user, async (c) => {
    const r = await c.query<{ s: boolean }>("select auth_is_staff($1) as s", [id]);
    return r.rows[0]?.s;
  });

describe("auth_is_staff", () => {
  it("is true for a listed, enabled, verified user", async () => {
    expect(await isStaff(ids.staff)).toBe(true);
  });
  it("is false for a user who is not listed", async () => {
    expect(await isStaff(ids.plain)).toBe(false);
  });
  it("is false for a listed user who is disabled", async () => {
    expect(await isStaff(ids.disabled)).toBe(false);
  });
  it("is false for a listed user with an unverified email", async () => {
    expect(await isStaff(ids.unverified)).toBe(false);
  });
  it("is false for an unknown id and for null", async () => {
    expect(await isStaff(randomUUID())).toBe(false);
    expect(await isStaff(null)).toBe(false);
  });
});

describe("staff_members is closed to app_user", () => {
  it("cannot read the list", async () => {
    await withClient(db.user, async (c) => {
      expect(await code(c.query("select * from staff_members"))).toBe("42501");
    });
  });
  it("cannot make itself or anyone staff", async () => {
    await withClient(db.user, async (c) => {
      expect(
        await code(
          c.query("insert into staff_members (user_id, note) values ($1, 'x')", [ids.plain]),
        ),
      ).toBe("42501");
    });
    expect(await isStaff(ids.plain)).toBe(false);
  });
  it("cannot change or remove a row", async () => {
    await withClient(db.user, async (c) => {
      expect(await code(c.query("update staff_members set note = 'y'"))).toBe("42501");
      expect(await code(c.query("delete from staff_members"))).toBe("42501");
    });
    expect(await isStaff(ids.staff)).toBe(true);
  });
  it("cannot reach the function through a public grant: only app_user may execute it", async () => {
    const r = await withClient(db.admin, (c) =>
      c.query<{ grantee: string }>(
        `select grantee from information_schema.routine_privileges
         where routine_schema = 'public' and routine_name = 'auth_is_staff'
           and privilege_type = 'EXECUTE' order by grantee`,
      ),
    );
    expect(r.rows.map((x) => x.grantee).filter((g) => g !== "app_owner")).toEqual(["app_user"]);
  });
  it("has row level security enabled and forced", async () => {
    const r = await withClient(db.admin, (c) =>
      c.query<{ on: boolean; forced: boolean }>(
        `select relrowsecurity as on, relforcerowsecurity as forced from pg_class
         where relname = 'staff_members' and relkind = 'r'`,
      ),
    );
    expect(r.rows[0]).toEqual({ on: true, forced: true });
  });
});

describe("Flags role lookup", () => {
  const tokens = {
    exact: randomUUID(),
    noProof: randomUUID(),
    expired: randomUUID(),
    revoked: randomUUID(),
    disabled: randomUUID(),
    unverified: randomUUID(),
  };
  const roleFor = (userId: string, tokenHash: string) =>
    withClient(db.user, async (c) => {
      const r = await c.query<{ role: string | null }>(
        "select auth_staff_flag_read_role($1, $2) as role",
        [userId, tokenHash],
      );
      return r.rows[0]?.role;
    });

  beforeAll(async () => {
    await withClient(db.admin, async (c) => {
      await c.query("update staff_members set staff_role = 'ops_admin' where user_id in ($1, $2)", [
        ids.disabled,
        ids.unverified,
      ]);
      for (const id of [ids.staff, ids.disabled, ids.unverified]) {
        await c.query(
          "insert into user_mfa (user_id, secret_enc, enabled_at) values ($1, 'unused synthetic fixture', now())",
          [id],
        );
      }
      for (const [userId, token, proof, expires, revoke] of [
        [ids.staff, tokens.exact, true, true, false],
        [ids.staff, tokens.noProof, false, true, false],
        [ids.staff, tokens.expired, true, false, false],
        [ids.staff, tokens.revoked, true, true, true],
        [ids.disabled, tokens.disabled, true, true, false],
        [ids.unverified, tokens.unverified, true, true, false],
      ] as const) {
        await c.query(
          `insert into sessions (user_id, token_hash, totp_enrollment_at, expires_at, revoked_at)
           select user_id, $2, case when $3 then enabled_at end,
             case when $4 then now() + interval '1 hour' else now() - interval '1 minute' end,
             case when $5 then now() end from user_mfa where user_id = $1`,
          [userId, token, proof, expires, revoke],
        );
      }
    });
  });

  it("keeps membership without a role dark and checks each exact session after assignment", async () => {
    expect(await roleFor(ids.staff, tokens.exact)).toBeNull();
    await withClient(db.admin, (c) =>
      c.query("update staff_members set staff_role = 'ops_admin' where user_id = $1", [ids.staff]),
    );
    expect(await roleFor(ids.staff, tokens.exact)).toBe("ops_admin");
    for (const token of [tokens.noProof, tokens.expired, tokens.revoked, randomUUID()]) {
      expect(await roleFor(ids.staff, token)).toBeNull();
    }
    expect(await roleFor(ids.plain, tokens.exact)).toBeNull();
    expect(await roleFor(ids.staff, tokens.disabled)).toBeNull();
    expect(await roleFor(ids.disabled, tokens.disabled)).toBeNull();
    expect(await roleFor(ids.unverified, tokens.unverified)).toBeNull();
    await withClient(db.admin, (c) =>
      c.query("update user_mfa set removed_at = now() where user_id = $1", [ids.staff]),
    );
    expect(await roleFor(ids.staff, tokens.exact)).toBeNull();
  });

  it("disallows a role write from the runtime login and rejects unknown role values", async () => {
    const write = "update staff_members set staff_role = $2 where user_id = $1";
    expect(await withClient(db.user, (c) => code(c.query(write, [ids.staff, "analyst"])))).toBe(
      "42501",
    );
    expect(
      await withClient(db.admin, (c) => code(c.query(write, [ids.staff, "unsupported"]))),
    ).toBe("23514");
  });
});
