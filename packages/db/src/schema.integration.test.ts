import { randomUUID } from "node:crypto";
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MIGRATIONS_DIR, migrate, readMigrations } from "./migrate.js";
import { SCHEMA_TABLES } from "./schema.js";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
  type TestCluster,
  type TestDatabase,
} from "./test-db.js";

// T0.3 integration suite. Runs on the postgres:18.7 container in CI (the authority) and on
// the embedded cluster locally. All tenant checks connect as app_user, never as a superuser.

const TENANT_TABLES = [
  "workspaces",
  "memberships",
  "credit_ledger",
  "credit_reservations",
  "audit_log",
  "sv_sites",
  "sv_site_verifications",
  "sv_google_connections",
  "sv_google_selection_drafts",
  "sv_provider_bindings",
  "sv_provider_usage",
  "ai_tracking_runs",
  "ai_check_results",
  "ai_prompts",
  "ai_tracking_results",
  "tracked_keywords",
  "keyword_ranks",
  "reports",
  "sv_data_provenance",
  "sv_trg_notices",
  "sv_audit_runs",
  "sv_audit_findings",
] as const;
const AUTH_TABLES = [
  "users",
  "oauth_accounts",
  "sessions",
  "email_tokens",
  "user_mfa",
  "mfa_recovery_codes",
  "mfa_pending_logins",
] as const;
const AUTH_FUNCTIONS = [
  "ai_tracking_workspaces",
  "auth_consume_email_token",
  "auth_create_email_token",
  "auth_create_session",
  "auth_create_user",
  "auth_find_oauth_account",
  "auth_find_session",
  "auth_find_user_by_email",
  "auth_find_user_by_id",
  "auth_get_preferences",
  "auth_is_staff",
  "auth_link_oauth_account",
  "auth_list_sessions",
  "auth_mark_email_verified",
  "auth_mfa_advance_counter",
  "auth_mfa_clear_failures",
  "auth_mfa_consume_recovery",
  "auth_mfa_count_recovery",
  "auth_mfa_enable",
  "auth_mfa_get",
  "auth_mfa_pending_consume",
  "auth_mfa_pending_create",
  "auth_mfa_pending_peek",
  "auth_mfa_put_pending",
  "auth_mfa_record_failure",
  "auth_mfa_remove",
  "auth_mfa_replace_recovery",
  "auth_record_login_failure",
  "auth_revoke_all_sessions",
  "auth_revoke_other_sessions",
  "auth_revoke_session",
  "auth_revoke_session_by_id",
  "auth_session_has_totp",
  "auth_set_password",
  "auth_staff_flag_read_role",
  "auth_start_totp_session",
  "auth_throttle_check",
  "auth_throttle_fail",
  "auth_throttle_reset",
  "auth_touch_session",
  "auth_update_profile",
  "can_bootstrap_owner",
  "current_member_role",
  "engine_spend_this_month",
  "ledger_expired_reservations",
  "memberships_keep_owner",
  "rate_limit_hit",
  "sv_audit_retention_mark",
  "sv_audit_run_cancel",
  "sv_audit_runs_reap_stale",
  "sv_audit_runs_to_dispatch",
  "sv_audit_weekly_due_sites",
  "sv_google_active_actor_session",
  "sv_google_commit_selection",
  "sv_google_disconnect_selection",
  "sv_google_report_live_revision",
  "sv_google_report_scope_current",
  "sv_job_overview",
  "workspace_invite_accept",
  "workspace_invite_create",
  "workspace_invite_list",
  "workspace_invite_revoke",
  "workspace_member_names",
];

let cluster: TestCluster;
let db: TestDatabase;

// Two workspaces and two users, seeded with the superuser (bypasses RLS on purpose).
const ids = {
  userA: randomUUID(),
  userB: randomUUID(),
  wsA: randomUUID(),
  wsB: randomUUID(),
  resA: randomUUID(),
  resB: randomUUID(),
};

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  await withClient(db.admin, async (c) => {
    await c.query(
      "insert into users (id, email) values ($1, 'a@example.test'), ($2, 'b@example.test')",
      [ids.userA, ids.userB],
    );
    await c.query(
      "insert into workspaces (id, name, slug, created_by) values ($1,'A','ws-a',$3), ($2,'B','ws-b',$4)",
      [ids.wsA, ids.wsB, ids.userA, ids.userB],
    );
    await c.query(
      "insert into memberships (workspace_id, user_id, role) values ($1,$3,'owner'), ($2,$4,'owner')",
      [ids.wsA, ids.wsB, ids.userA, ids.userB],
    );
    await c.query(
      "insert into credit_reservations (id, workspace_id, amount, status, expires_at) values ($1,$3,20,'held', now() + interval '1 hour'), ($2,$4,5,'held', now() + interval '1 hour')",
      [ids.resA, ids.resB, ids.wsA, ids.wsB],
    );
    await c.query(
      `insert into credit_ledger (workspace_id, kind, amount, reservation_id, idempotency_key) values
        ($1,'grant',100,null,'g-a'), ($1,'reserve',-20,$3,'r-a'), ($2,'grant',50,null,'g-b'), ($2,'reserve',-5,$4,'r-b')`,
      [ids.wsA, ids.wsB, ids.resA, ids.resB],
    );
    await c.query(
      "insert into audit_log (workspace_id, action) values ($1,'x.a'), ($2,'x.b'), (null,'x.system')",
      [ids.wsA, ids.wsB],
    );
  });
}, 120_000);

afterAll(async () => {
  await db.drop();
  await cluster.stop();
});

async function code(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "no error";
  } catch (error) {
    return (error as { code?: string }).code ?? "no code";
  }
}

describe("migrations", () => {
  it("applies in order, is idempotent, and is forward-only", async () => {
    const files = await readMigrations();
    expect(files.map((f) => f.name)).toEqual([
      "0000_roles_and_schema.sql",
      "0001_ledger_integrity.sql",
      "0002_rls_grants_auth_functions.sql",
      "0003_auth_functions_flows.sql",
      "0004_workspaces_roles_invites.sql",
      "0005_ledger_expiry_candidates.sql",
      "0006_queue_schema.sql",
      "0007_settings_profile_sessions_members.sql",
      "0008_rate_limits.sql",
      "0009_audit_user_events.sql",
      "0010_audit_auth_events.sql",
      "0011_sv_sites.sql",
      "0012_sv_providers_usage_limits.sql",
      "0013_sv_provenance_licenses.sql",
      "0014_sv_score_configs.sql",
      "0015_sv_provider_policies.sql",
      "0016_sv_verification_hardening.sql",
      "0017_sv_trg_notices.sql",
      "0018_sv_audit_results.sql",
      "0019_staff_members.sql",
      "0020_audit_more_events.sql",
      "0021_audit_run_guards.sql",
      "0022_audit_dispatch_candidates.sql",
      "0023_audit_cancel_and_reaper.sql",
      "0024_job_overview.sql",
      "0025_audit_retention_marks.sql",
      "0026_auth_throttle.sql",
      "0027_ledger_period_expiry.sql",
      "0028_ai_tracking_runs.sql",
      "0029_ai_check_results.sql",
      "0030_workspace_plan.sql",
      "0031_engine_call_log.sql",
      "0032_ai_prompts_tracking_results.sql",
      "0033_ai_tracking_workspaces.sql",
      "0034_user_mfa.sql",
      "0035_keyword_tracking.sql",
      "0036_reports.sql",
      "0037_mfa_pending_logins.sql",
      "0038_site_weekly_audit.sql",
      "0039_free_tool_runs.sql",
      "0040_sv_google_pending.sql",
      "0041_sv_google_connections.sql",
      "0042_sv_google_selection_drafts.sql",
      "0043_sv_google_selection_guard.sql",
      "0044_sv_google_disconnect_guard.sql",
      "0045_sv_google_daily_reports.sql",
      "0046_sv_google_report_revision.sql",
      "0047_auth_session_totp_proof.sql",
      "0048_staff_flag_read_roles.sql",
      "0049_auth_revoke_other_sessions.sql",
    ]);
    expect(files.some((f) => /down|rollback|revert/i.test(f.name))).toBe(false);
    const again = await withClient(db.admin, (c) => migrate(c));
    expect(again).toEqual([]);
    const rows = await withClient(db.admin, (c) =>
      c.query<{ name: string }>("select name from migrations_meta.schema_migrations order by name"),
    );
    expect(rows.rows.map((r) => r.name)).toEqual(files.map((f) => f.name));
  });

  it("refuses to run when an applied migration file was edited", async () => {
    const dir = await mkdtemp(join(tmpdir(), "mig-"));
    try {
      await cp(MIGRATIONS_DIR, dir, { recursive: true });
      const first = join(dir, "0000_roles_and_schema.sql");
      await writeFile(first, (await readFile(first, "utf8")) + "\n-- edited\n");
      await expect(withClient(db.admin, (c) => migrate(c, dir))).rejects.toThrow(
        /changed after it was applied/,
      );
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("keeps the Drizzle schema in step with the migrated database (no drift)", async () => {
    const rows = await withClient(db.admin, (c) =>
      c.query<{ table_name: string; column_name: string }>(
        "select table_name, column_name from information_schema.columns where table_schema = 'public'",
      ),
    );
    const actual = new Map<string, Set<string>>();
    for (const r of rows.rows) {
      actual.set(r.table_name, (actual.get(r.table_name) ?? new Set()).add(r.column_name));
    }
    expect([...actual.keys()].sort()).toEqual(Object.keys(SCHEMA_TABLES).sort());
    for (const [name, table] of Object.entries(SCHEMA_TABLES)) {
      const declared = getTableConfig(table)
        .columns.map((c) => c.name)
        .sort();
      expect(declared, name).toEqual([...(actual.get(name) ?? [])].sort());
    }
  });

  it("does not use session-level app settings anywhere in db code or SQL", async () => {
    const files = [
      ...(await readdir(MIGRATIONS_DIR)).map((f) => join(MIGRATIONS_DIR, f)),
      ...(await readdir(join(MIGRATIONS_DIR, "../src")))
        .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts"))
        .map((f) => join(MIGRATIONS_DIR, "../src", f)),
    ];
    for (const file of files) {
      const text = await readFile(file, "utf8");
      expect(text, file).not.toMatch(/set\s+(session\s+)?app\./i);
      expect(text, file).not.toMatch(/set_config\([^)]*,\s*false\s*\)/i);
    }
  });
});

describe("roles", () => {
  it("app_user and app_owner are plain roles; app_user owns nothing and cannot create", async () => {
    const r = await withClient(db.admin, async (c) => {
      const roles = await c.query<{
        rolname: string;
        rolsuper: boolean;
        rolbypassrls: boolean;
        rolcreaterole: boolean;
        rolcreatedb: boolean;
      }>(
        "select rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb from pg_roles where rolname in ('app_user','app_owner') order by rolname",
      );
      const owned = await c.query<{ relname: string; owner: string }>(
        "select c.relname, pg_get_userbyid(c.relowner) as owner from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'",
      );
      return { roles: roles.rows, owned: owned.rows };
    });
    for (const role of r.roles) {
      expect(role.rolsuper, role.rolname).toBe(false);
      expect(role.rolbypassrls, role.rolname).toBe(false);
      expect(role.rolcreaterole, role.rolname).toBe(false);
      expect(role.rolcreatedb, role.rolname).toBe(false);
    }
    expect(r.owned.length).toBe(Object.keys(SCHEMA_TABLES).length);
    expect(r.owned.every((t) => t.owner === "app_owner")).toBe(true);
    await withClient(db.user, async (c) => {
      expect(await code(c.query("create table nope (id int)"))).toBe("42501");
      expect(await code(c.query("truncate credit_ledger"))).toBe("42501");
      expect(await code(c.query("truncate audit_log"))).toBe("42501");
      const me = await c.query<{ s: boolean }>(
        "select rolsuper as s from pg_roles where rolname = current_user",
      );
      expect(me.rows[0]?.s).toBe(false);
    });
  });

  it("migrations do not contain passwords", async () => {
    for (const f of await readMigrations()) expect(f.sql).not.toMatch(/password\s+'/i);
  });
});

describe("catalog checks", () => {
  it("every table with a workspace_id column has RLS enabled and forced", async () => {
    const rows = await withClient(db.admin, (c) =>
      c.query<{ relname: string; on: boolean; forced: boolean }>(
        `select c.relname, c.relrowsecurity as on, c.relforcerowsecurity as forced
         from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r'
           and exists (select 1 from information_schema.columns k
                       where k.table_schema = 'public' and k.table_name = c.relname and k.column_name = 'workspace_id')`,
      ),
    );
    expect(rows.rows.map((r) => r.relname).sort()).toEqual(
      [
        "ai_check_results",
        "ai_prompts",
        "ai_tracking_results",
        "ai_tracking_runs",
        "audit_log",
        "credit_ledger",
        "credit_reservations",
        "email_tokens",
        "keyword_ranks",
        "memberships",
        "reports",
        "sv_audit_findings",
        "sv_audit_retention_marks",
        "sv_audit_runs",
        "sv_data_provenance",
        "sv_google_pending",
        "sv_google_connections",
        "sv_google_daily_reports",
        "sv_google_selection_drafts",
        "sv_provider_bindings",
        "sv_provider_usage",
        "sv_site_verifications",
        "sv_sites",
        "sv_trg_notices",
        "tracked_keywords",
        "workspaces",
      ]
        .filter((n) => n !== "workspaces")
        .sort(),
    );
    for (const r of rows.rows) {
      expect(r.on, r.relname).toBe(true);
      expect(r.forced, r.relname).toBe(true);
    }
  });

  it("every granted command on a tenant table has a policy for app_user", async () => {
    const result = await withClient(db.admin, async (c) => {
      const out: Record<string, string[]> = {};
      for (const table of TENANT_TABLES) {
        const privs = await c.query<{ p: string }>(
          "select p from unnest(array['SELECT','INSERT','UPDATE','DELETE']) p where has_table_privilege('app_user', $1, p)",
          [table],
        );
        const pol = await c.query<{ cmd: string }>(
          "select cmd from pg_policies where schemaname = 'public' and tablename = $1 and 'app_user' = any(roles)",
          [table],
        );
        const have = new Set(pol.rows.map((r) => r.cmd.toUpperCase()));
        out[table] = privs.rows.map((r) => r.p).filter((p) => !have.has(p) && !have.has("ALL"));
      }
      return out;
    });
    for (const table of TENANT_TABLES) expect(result[table], table).toEqual([]);
  });

  it("only the listed auth functions are SECURITY DEFINER, each with a fixed search_path and EXECUTE only for app_user", async () => {
    const rows = await withClient(db.admin, (c) =>
      c.query<{
        proname: string;
        owner: string;
        config: string[] | null;
        public_exec: boolean;
        app_exec: boolean;
      }>(
        `select p.proname, pg_get_userbyid(p.proowner) as owner, p.proconfig as config,
                has_function_privilege('public', p.oid, 'EXECUTE') as public_exec,
                has_function_privilege('app_user', p.oid, 'EXECUTE') as app_exec
         from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prosecdef order by p.proname`,
      ),
    );
    expect(rows.rows.map((r) => r.proname)).toEqual(AUTH_FUNCTIONS);
    for (const r of rows.rows) {
      expect(r.owner, r.proname).toBe("app_owner");
      expect(
        (r.config ?? []).some((s) => s.startsWith("search_path=")),
        r.proname,
      ).toBe(true);
      expect(r.public_exec, r.proname).toBe(false);
      expect(r.app_exec, r.proname).toBe(true);
    }
  });

  it("there are no views in the public schema (any future view must be security_invoker)", async () => {
    const rows = await withClient(db.admin, (c) =>
      c.query(
        "select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind in ('v','m')",
      ),
    );
    expect(rows.rowCount).toBe(0);
  });
});

describe("auth tables are closed to a tenant role (ADR-004)", () => {
  it.each(AUTH_TABLES)(
    "app_user cannot read %s directly, even with app.user_id set",
    async (table) => {
      await withClient(db.user, async (c) => {
        expect(await code(c.query(`select * from ${table}`))).toBe("42501");
        await c.query("begin");
        await c.query("select set_config('app.user_id', $1, true)", [ids.userA]);
        expect(await code(c.query(`select count(*) from ${table}`))).toBe("42501");
        await c.query("rollback");
      });
    },
  );

  it.each(AUTH_TABLES)("app_user cannot write %s directly", async (table) => {
    const col = table === "user_mfa" || table === "mfa_recovery_codes" ? "user_id" : "id";
    await withClient(db.user, async (c) => {
      expect(await code(c.query(`delete from ${table}`))).toBe("42501");
      expect(await code(c.query(`update ${table} set ${col} = ${col}`))).toBe("42501");
    });
  });

  it("the auth functions work end to end as app_user", async () => {
    await withClient(db.user, async (c) => {
      const created = await c.query<{ auth_create_user: string }>(
        "select auth_create_user('Case@Example.Test', 'hash-value', 'Case', 'en')",
      );
      const userId = created.rows[0]?.auth_create_user ?? "";
      expect(userId).toMatch(/^[0-9a-f-]{36}$/);
      const found = await c.query<{ id: string; locale: string; is_disabled: boolean }>(
        "select * from auth_find_user_by_email('case@example.test')",
      );
      expect(found.rows[0]?.id).toBe(userId);
      expect(found.rows[0]?.locale).toBe("en");
      expect(
        await code(c.query("select auth_create_user('CASE@example.test', null, null, 'ar')")),
      ).toBe("23505");

      await c.query(
        "select auth_create_session($1, 'tok-1', 'agent', 'iphash', now() + interval '1 day')",
        [userId],
      );
      const s = await c.query<{ user_id: string; revoked_at: string | null }>(
        "select * from auth_find_session('tok-1')",
      );
      expect(s.rows[0]?.user_id).toBe(userId);
      expect(s.rows[0]?.revoked_at).toBeNull();
      expect(
        (await c.query<{ r: boolean }>("select auth_revoke_session('tok-1') as r")).rows[0]?.r,
      ).toBe(true);
      expect(
        (await c.query<{ r: boolean }>("select auth_revoke_session('tok-1') as r")).rows[0]?.r,
      ).toBe(false);
      await c.query(
        "select auth_create_session($1, 'tok-2', null, null, now() + interval '1 day')",
        [userId],
      );
      await c.query(
        "select auth_create_session($1, 'tok-3', null, null, now() + interval '1 day')",
        [userId],
      );
      expect(
        (await c.query<{ n: number }>("select auth_revoke_all_sessions($1) as n", [userId])).rows[0]
          ?.n,
      ).toBe(2);

      await c.query(
        "select auth_create_email_token($1, 'case@example.test', 'verify_email', 'et-1', null, null, now() + interval '1 hour')",
        [userId],
      );
      const used = await c.query("select * from auth_consume_email_token('et-1', 'verify_email')");
      expect(used.rowCount).toBe(1);
      const again = await c.query("select * from auth_consume_email_token('et-1', 'verify_email')");
      expect(again.rowCount).toBe(0);
      await c.query(
        "select auth_create_email_token($1, 'case@example.test', 'reset_password', 'et-2', null, null, now() - interval '1 minute')",
        [userId],
      );
      expect(
        (await c.query("select * from auth_consume_email_token('et-2', 'reset_password')"))
          .rowCount,
      ).toBe(0);
      expect(
        (await c.query("select * from auth_consume_email_token('et-1', 'reset_password')"))
          .rowCount,
      ).toBe(0);
    });
  });
});

describe("row-level security on tenant tables (as app_user)", () => {
  it.each(TENANT_TABLES)("%s: no context means zero rows and no error", async (table) => {
    await withClient(db.user, async (c) => {
      const r = await c.query(`select * from ${table}`);
      expect(r.rowCount).toBe(0);
    });
  });

  it("zero rows after a previous transaction on the same connection set the context", async () => {
    await withClient(db.user, async (c) => {
      const inside = await inTenant(c, { workspaceId: ids.wsA, userId: ids.userA }, () =>
        c.query("select * from credit_ledger"),
      );
      expect(inside.rowCount).toBe(2);
      const after = await c.query("select * from credit_ledger");
      expect(after.rowCount).toBe(0);
      const setting = await c.query<{ v: string }>(
        "select current_setting('app.workspace_id', true) as v",
      );
      expect(setting.rows[0]?.v).toBe("");
    });
  });

  it("workspace A context sees only A rows on every tenant table", async () => {
    await withClient(db.user, async (c) => {
      await inTenant(c, { workspaceId: ids.wsA, userId: ids.userA }, async () => {
        for (const table of ["credit_ledger", "credit_reservations", "audit_log"]) {
          const r = await c.query<{ workspace_id: string }>(`select workspace_id from ${table}`);
          expect(r.rowCount, table).toBeGreaterThan(0);
          expect(
            r.rows.every((x) => x.workspace_id === ids.wsA),
            table,
          ).toBe(true);
        }
        const ws = await c.query<{ id: string }>("select id from workspaces");
        expect(ws.rows.map((w) => w.id)).toEqual([ids.wsA]);
        const bal = await c.query<{ b: string }>("select credit_balance($1) as b", [ids.wsA]);
        expect(bal.rows[0]?.b).toBe("80");
        const other = await c.query<{ b: string }>("select credit_balance($1) as b", [ids.wsB]);
        expect(other.rows[0]?.b).toBe("0");
      });
    });
  });

  it("workspace A context cannot write into workspace B", async () => {
    const asA = { workspaceId: ids.wsA, userId: ids.userA };
    await withClient(db.user, async (c) => {
      // each failing statement runs in its own transaction, so one error never hides the next check
      const ins = await inTenant(c, asA, () =>
        code(
          c.query(
            "insert into credit_ledger (workspace_id, kind, amount, idempotency_key) values ($1,'grant',1,'x-b')",
            [ids.wsB],
          ),
        ),
      );
      expect(ins).toBe("42501");
      const move = await inTenant(c, asA, () =>
        code(
          c.query("update credit_reservations set workspace_id = $1 where id = $2", [
            ids.wsB,
            ids.resA,
          ]),
        ),
      );
      expect(move).toBe("42501");
      const upd = await inTenant(c, asA, () =>
        c.query("update credit_reservations set status = 'released' where workspace_id = $1", [
          ids.wsB,
        ]),
      );
      expect(upd.rowCount).toBe(0);
      const del = await inTenant(c, asA, () =>
        c.query("delete from memberships where workspace_id = $1", [ids.wsB]),
      );
      expect(del.rowCount).toBe(0);
    });
  });

  it("app_user can insert and read its own workspace ledger rows, and audit rows with a null workspace stay hidden", async () => {
    await withClient(db.user, async (c) => {
      await inTenant(c, { workspaceId: ids.wsA, userId: ids.userA }, async () => {
        await c.query(
          "insert into credit_ledger (workspace_id, kind, amount, idempotency_key) values ($1,'grant',7,'g-a-2')",
          [ids.wsA],
        );
        const bal = await c.query<{ b: string }>("select credit_balance($1) as b", [ids.wsA]);
        expect(bal.rows[0]?.b).toBe("87");
        const audit = await c.query<{ action: string }>("select action from audit_log");
        expect(audit.rows.map((a) => a.action)).toEqual(["x.a"]);
        expect(
          await code(c.query("insert into audit_log (workspace_id, action) values (null, 'nope')")),
        ).toBe("42501");
      });
    });
  });

  it("membership list is visible by user id without an active workspace; workspaces follow memberships", async () => {
    await withClient(db.user, async (c) => {
      const asA = { userId: ids.userA };
      await inTenant(c, asA, async () => {
        const m = await c.query<{ workspace_id: string }>("select workspace_id from memberships");
        expect(m.rows.map((x) => x.workspace_id)).toEqual([ids.wsA]);
        const w = await c.query<{ id: string }>("select id from workspaces");
        expect(w.rows.map((x) => x.id)).toEqual([ids.wsA]);
      });
      const asOther = await inTenant(c, asA, () =>
        code(
          c.query("insert into workspaces (name, slug, created_by) values ('N','n-1',$1)", [
            ids.userB,
          ]),
        ),
      );
      expect(asOther).toBe("42501");
      // The new row is not visible yet (no membership, not the active workspace), so RETURNING
      // fails the SELECT policy. The app supplies the id itself and inserts without RETURNING.
      const returning = await inTenant(c, asA, () =>
        code(
          c.query(
            "insert into workspaces (name, slug, created_by) values ('N','n-3',$1) returning id",
            [ids.userA],
          ),
        ),
      );
      expect(returning).toBe("42501");
      const own = await inTenant(c, asA, () =>
        c.query("insert into workspaces (id, name, slug, created_by) values ($2,'N','n-2',$1)", [
          ids.userA,
          randomUUID(),
        ]),
      );
      expect(own.rowCount).toBe(1);
    });
  });

  it("a superuser connection bypasses RLS, so the app must never use one", async () => {
    await withClient(db.admin, async (c) => {
      const r = await c.query("select * from credit_ledger");
      expect(r.rowCount).toBeGreaterThanOrEqual(4);
    });
  });
});

describe("credit ledger integrity (ADR-005)", () => {
  async function insert(
    kind: string,
    amount: number,
    extra: { reservation?: string | null; reason?: string | null; key?: string } = {},
  ) {
    return withClient(db.admin, (c) =>
      code(
        c.query(
          "insert into credit_ledger (workspace_id, kind, amount, reservation_id, reason, idempotency_key) values ($1,$2,$3,$4,$5,$6)",
          [
            ids.wsA,
            kind,
            amount,
            extra.reservation ?? null,
            extra.reason ?? null,
            extra.key ?? `k-${randomUUID()}`,
          ],
        ),
      ),
    );
  }

  it("enforces the sign rule for every kind (23514 = check violation)", async () => {
    expect(await insert("grant", 0)).toBe("23514");
    expect(await insert("grant", -1)).toBe("23514");
    expect(await insert("purchase", -5)).toBe("23514");
    expect(await insert("reserve", 5, { reservation: ids.resA })).toBe("23514");
    expect(await insert("reserve", 0, { reservation: ids.resA })).toBe("23514");
    expect(await insert("commit", 3, { reservation: ids.resA })).toBe("23514");
    expect(await insert("release", -3, { reservation: ids.resA })).toBe("23514");
    expect(await insert("refund", -3)).toBe("23514");
    expect(await insert("adjust", -3, { reason: "chargeback" })).toBe("23514");
    expect(await insert("adjust", 0, { reason: "none" })).toBe("23514");
    expect(await insert("bogus", 1)).toBe("23514");
  });

  it("accepts the valid shape of every kind", async () => {
    expect(await insert("grant", 1)).toBe("no error");
    expect(await insert("purchase", 1)).toBe("no error");
    expect(await insert("reserve", -1, { reservation: ids.resA })).toBe("no error");
    expect(await insert("commit", 0, { reservation: ids.resA })).toBe("no error");
    expect(await insert("release", 1, { reservation: ids.resA })).toBe("no error");
    expect(await insert("refund", 1)).toBe("no error");
    expect(await insert("adjust", 1, { reason: "manual correction" })).toBe("no error");
  });

  it("period_expiry: negative only, no reservation, reason required; a positive one is refused", async () => {
    expect(await insert("period_expiry", -5, { reason: "period 2026-12 ended" })).toBe("no error");
    expect(await insert("period_expiry", 5, { reason: "x" })).toBe("23514");
    expect(await insert("period_expiry", 0, { reason: "x" })).toBe("23514");
    expect(await insert("period_expiry", -5)).toBe("23514");
    expect(await insert("period_expiry", -5, { reason: "  " })).toBe("23514");
    expect(await insert("period_expiry", -5, { reason: "x", reservation: ids.resA })).toBe("23514");
  });

  it("requires a reservation for reserve, commit, release and a reason for adjust", async () => {
    expect(await insert("reserve", -1)).toBe("23514");
    expect(await insert("commit", 0)).toBe("23514");
    expect(await insert("release", 1)).toBe("23514");
    expect(await insert("adjust", 1)).toBe("23514");
    expect(await insert("adjust", 1, { reason: "   " })).toBe("23514");
  });

  it("rejects empty and over-long idempotency keys, duplicate keys per workspace, and unknown reservations", async () => {
    expect(await insert("grant", 1, { key: "" })).toBe("23514");
    expect(await insert("grant", 1, { key: "x".repeat(201) })).toBe("23514");
    expect(await insert("grant", 1, { key: "dup-1" })).toBe("no error");
    expect(await insert("grant", 1, { key: "dup-1" })).toBe("23505");
    expect(await insert("reserve", -1, { reservation: randomUUID() })).toBe("23503");
  });

  it("is append-only: UPDATE, DELETE and TRUNCATE raise for the superuser, and TRUNCATE raises for the owner", async () => {
    await withClient(db.admin, async (c) => {
      for (const sql of [
        "update credit_ledger set amount = amount",
        "delete from credit_ledger",
        "truncate credit_ledger",
      ]) {
        const result = await c.query(sql).then(
          () => "no error",
          (e: unknown) => (e instanceof Error ? e.message : String(e)),
        );
        expect(result, sql).toContain("append-only");
      }
    });
    // The owner is subject to FORCE RLS and has no ledger policy, so row triggers see no rows.
    // TRUNCATE is a statement trigger and still fires, which is why that trigger exists.
    await withClient(db.owner, async (c) => {
      const result = await c.query("truncate credit_ledger").then(
        () => "no error",
        (e: unknown) => (e instanceof Error ? e.message : String(e)),
      );
      expect(result).toContain("append-only");
      const rows = await c.query("select * from credit_ledger");
      expect(rows.rowCount).toBe(0);
    });
  });

  it("app_user has no UPDATE, DELETE or TRUNCATE privilege on the ledger or the audit log", async () => {
    const r = await withClient(db.admin, (c) =>
      c.query<{ t: string; p: string; has: boolean }>(
        `select t, p, has_table_privilege('app_user', t, p) as has
         from unnest(array['credit_ledger','audit_log']) t, unnest(array['UPDATE','DELETE','TRUNCATE']) p`,
      ),
    );
    expect(r.rows.every((x) => !x.has)).toBe(true);
  });

  it("credit_balance is the sum of all ledger rows and is zero for an empty workspace", async () => {
    await withClient(db.admin, async (c) => {
      const empty = randomUUID();
      await c.query("insert into workspaces (id, name, slug, created_by) values ($1,'E',$2,$3)", [
        empty,
        `e-${empty}`,
        ids.userA,
      ]);
      const zero = await c.query<{ b: string }>("select credit_balance($1) as b", [empty]);
      expect(zero.rows[0]?.b).toBe("0");
      const sum = await c.query<{ s: string; b: string }>(
        "select sum(amount)::text as s, credit_balance($1)::text as b from credit_ledger where workspace_id = $1",
        [ids.wsB],
      );
      expect(sum.rows[0]?.b).toBe(sum.rows[0]?.s);
      expect(sum.rows[0]?.b).toBe("45");
    });
  });

  it("credit_balance is SECURITY INVOKER, so a caller without context sees 0", async () => {
    await withClient(db.user, async (c) => {
      const r = await c.query<{ b: string }>("select credit_balance($1) as b", [ids.wsA]);
      expect(r.rows[0]?.b).toBe("0");
    });
  });
});

describe("settings functions (migration 0007)", () => {
  const sessionA = randomUUID();
  const sessionB = randomUUID();
  const sessionOldA = randomUUID();

  beforeAll(async () => {
    await withClient(db.admin, async (c) => {
      await c.query(
        `insert into sessions (id, user_id, token_hash, user_agent, ip_hash, expires_at, revoked_at) values
          ($1, $4, 'th-a', 'UA-A', 'iph-a', now() + interval '1 day', null),
          ($2, $5, 'th-b', 'UA-B', 'iph-b', now() + interval '1 day', null),
          ($3, $4, 'th-old', 'UA-OLD', 'iph-old', now() + interval '1 day', now())`,
        [sessionA, sessionB, sessionOldA, ids.userA, ids.userB],
      );
      await c.query("update users set display_name = 'Alice' where id = $1", [ids.userA]);
      await c.query("update users set display_name = 'Bob' where id = $1", [ids.userB]);
    });
  });

  it("lists only the caller's active sessions and never the token or ip hash", async () => {
    await withClient(db.user, async (c) => {
      const res = await c.query<Record<string, unknown>>("select * from auth_list_sessions($1)", [
        ids.userA,
      ]);
      expect(res.rows.map((r) => r.session_id)).toEqual([sessionA]);
      expect(Object.keys(res.rows[0] ?? {}).sort()).toEqual([
        "created_at",
        "expires_at",
        "last_seen_at",
        "session_id",
        "user_agent",
      ]);
    });
  });

  it("revokes a session only for its owner, with the same answer for someone else's and a missing one", async () => {
    await withClient(db.user, async (c) => {
      const other = await c.query<{ r: boolean }>("select auth_revoke_session_by_id($1, $2) as r", [
        ids.userA,
        sessionB,
      ]);
      const missing = await c.query<{ r: boolean }>(
        "select auth_revoke_session_by_id($1, $2) as r",
        [ids.userA, randomUUID()],
      );
      expect(other.rows[0]?.r).toBe(false);
      expect(missing.rows[0]?.r).toBe(false);
      const still = await c.query("select 1 from auth_list_sessions($1)", [ids.userB]);
      expect(still.rowCount).toBe(1);
      const own = await c.query<{ r: boolean }>("select auth_revoke_session_by_id($1, $2) as r", [
        ids.userA,
        sessionA,
      ]);
      expect(own.rows[0]?.r).toBe(true);
      const gone = await c.query("select 1 from auth_list_sessions($1)", [ids.userA]);
      expect(gone.rowCount).toBe(0);
    });
  });

  it("updates only the named user's profile and rejects bad values at the table", async () => {
    await withClient(db.user, async (c) => {
      const ok = await c.query<{ r: boolean }>(
        "select auth_update_profile($1, 'Alice Z', 'en', 'arab') as r",
        [ids.userA],
      );
      expect(ok.rows[0]?.r).toBe(true);
      const mine = await c.query("select * from auth_get_preferences($1)", [ids.userA]);
      expect(mine.rows[0]).toEqual({
        display_name: "Alice Z",
        locale: "en",
        numbering_system: "arab",
      });
      const theirs = await c.query("select * from auth_get_preferences($1)", [ids.userB]);
      expect(theirs.rows[0]).toEqual({
        display_name: "Bob",
        locale: "ar",
        numbering_system: "latn",
      });
      expect(
        await code(c.query("select auth_update_profile($1, 'x', 'fr', 'latn')", [ids.userA])),
      ).toBe("23514");
      expect(
        await code(c.query("select auth_update_profile($1, 'x', 'ar', 'deva')", [ids.userA])),
      ).toBe("23514");
      const none = await c.query<{ r: boolean }>(
        "select auth_update_profile($1, 'x', 'ar', 'latn') as r",
        [randomUUID()],
      );
      expect(none.rows[0]?.r).toBe(false);
    });
  });

  it("writes a user-level audit row with each profile change and session revoke, and nothing else can", async () => {
    const actor = randomUUID();
    const target = randomUUID();
    await withClient(db.admin, async (a) => {
      await a.query("insert into users (id, email, display_name) values ($1, $2, 'Audit Actor')", [
        actor,
        `audit-${actor}@example.test`,
      ]);
      await a.query(
        "insert into sessions (id, user_id, token_hash, expires_at) values ($1, $2, $3, now() + interval '1 day')",
        [target, actor, `hash-${target}`],
      );
    });
    await withClient(db.user, async (c) => {
      await c.query("select auth_update_profile($1, 'Secret Name', 'en', 'arab')", [actor]);
      await c.query("select auth_revoke_session_by_id($1, $2)", [actor, target]);
      // no change made, so no row: wrong owner and unknown user
      await c.query("select auth_revoke_session_by_id($1, $2)", [ids.userB, target]);
      await c.query("select auth_update_profile($1, 'x', 'ar', 'latn')", [randomUUID()]);
      // app_user cannot read, write or forge a null-workspace row directly
      const visible = await c.query("select 1 from audit_log where actor_user_id = $1", [actor]);
      expect(visible.rowCount).toBe(0);
      expect(
        await code(
          c.query(
            "insert into audit_log (workspace_id, actor_user_id, action) values (null, $1, 'profile.update')",
            [actor],
          ),
        ),
      ).toBe("42501");
    });
    const rows = await withClient(db.admin, (a) =>
      a.query<{ action: string; workspace_id: string | null; target_id: string; meta: unknown }>(
        "select action, workspace_id, target_id, meta from audit_log where actor_user_id = $1 order by id",
        [actor],
      ),
    );
    expect(rows.rows).toEqual([
      {
        action: "profile.update",
        workspace_id: null,
        target_id: actor,
        meta: { locale: "en", numbering_system: "arab" },
      },
      { action: "session.revoke", workspace_id: null, target_id: target, meta: {} },
    ]);
    expect(JSON.stringify(rows.rows)).not.toContain("Secret Name");
  });

  it("audits sign-in, sign-out, sign-out-all and password changes without storing secrets", async () => {
    const actor = randomUUID();
    const other = randomUUID();
    const secretHash = "argon2id$SECRET-HASH-VALUE";
    const tokenHash = `tok-${randomUUID()}`;
    await withClient(db.admin, async (a) => {
      for (const id of [actor, other]) {
        await a.query("insert into users (id, email, display_name) values ($1, $2, 'Auth Audit')", [
          id,
          `auth-audit-${id}@example.test`,
        ]);
      }
    });
    let sessionId = "";
    await withClient(db.user, async (c) => {
      const made = await c.query<{ id: string }>(
        "select auth_create_session($1, $2, 'ua', 'iphash-1', now() + interval '1 day') as id",
        [actor, tokenHash],
      );
      sessionId = made.rows[0]?.id ?? "";
      await c.query(
        "select auth_create_session($1, $2, 'ua', 'iphash-2', now() + interval '1 day')",
        [actor, `tok-${randomUUID()}`],
      );
      await c.query("select auth_set_password($1, $2)", [actor, secretHash]);
      await c.query("select auth_set_password($1, null)", [actor]);
      // nothing changed, so no row: unknown token, unknown user, already-revoked token
      await c.query("select auth_set_password($1, $2)", [randomUUID(), secretHash]);
      await c.query("select auth_revoke_session('no-such-token')");
      await c.query("select auth_revoke_all_sessions($1)", [other]);
      await c.query("select auth_revoke_session($1)", [tokenHash]);
      await c.query("select auth_revoke_session($1)", [tokenHash]);
      await c.query("select auth_revoke_all_sessions($1)", [actor]);
      await c.query("select auth_revoke_all_sessions($1)", [actor]);
      // app_user cannot read or forge these rows
      expect(
        (await c.query("select 1 from audit_log where actor_user_id = $1", [actor])).rowCount,
      ).toBe(0);
      expect(
        await code(
          c.query(
            "insert into audit_log (workspace_id, actor_user_id, action) values (null, $1, 'auth.login')",
            [actor],
          ),
        ),
      ).toBe("42501");
    });
    const rows = await withClient(db.admin, (a) =>
      a.query<{
        action: string;
        actor_user_id: string;
        target_id: string;
        ip_hash: string | null;
        meta: unknown;
      }>(
        "select action, actor_user_id, target_id, ip_hash, meta from audit_log where actor_user_id in ($1, $2) order by id",
        [actor, other],
      ),
    );
    expect(rows.rows.map((r) => [r.action, r.actor_user_id])).toEqual([
      ["auth.login", actor],
      ["auth.login", actor],
      ["auth.password_set", actor],
      ["auth.password_remove", actor],
      ["auth.logout", actor],
      ["auth.logout_all", actor],
    ]);
    expect(rows.rows[0]).toMatchObject({ target_id: sessionId, ip_hash: "iphash-1" });
    expect(rows.rows[4]).toMatchObject({ target_id: sessionId, ip_hash: null });
    expect(rows.rows[5]?.meta).toEqual({ revoked: 1 });
    const dump = JSON.stringify(rows.rows);
    expect(dump).not.toContain(secretHash);
    expect(dump).not.toContain(tokenHash);
  });

  it("tells a safe runtime login from an unsafe one with the statement the web readiness check runs", async () => {
    const modulePath = new URL("../../../apps/web/lib/db-role.ts", import.meta.url).href;
    const mod = (await import(modulePath)) as {
      ROLE_FACTS_SQL: string;
      unsafeRuntimeRole: (f: unknown) => string | null;
    };
    const verdict = async (config: typeof db.user) =>
      withClient(config, async (c) => {
        const r = await c.query(mod.ROLE_FACTS_SQL);
        expect(r.rows).toHaveLength(1);
        return mod.unsafeRuntimeRole(r.rows[0]);
      });
    expect(await verdict(db.user)).toBeNull();
    expect(await verdict(db.owner)).toMatch(/app_owner/);
    expect(await verdict(db.admin)).toMatch(/superuser/);
  });

  it("gives member names to a member of that workspace only", async () => {
    await withClient(db.user, async (c) => {
      const mine = await inTenant(c, { userId: ids.userA }, () =>
        c.query("select user_id, display_name from workspace_member_names($1)", [ids.wsA]),
      );
      expect(mine.rows).toEqual([{ user_id: ids.userA, display_name: "Alice Z" }]);
      // userA is not a member of wsB: refused, whatever the workspace id says.
      expect(
        await code(
          inTenant(c, { userId: ids.userA }, () =>
            c.query("select * from workspace_member_names($1)", [ids.wsB]),
          ),
        ),
      ).toBe("42501");
      // No user context at all: refused.
      expect(await code(c.query("select * from workspace_member_names($1)", [ids.wsA]))).toBe(
        "42501",
      );
    });
  });
});

describe("rate limit counters (migration 0008)", () => {
  const hit = (c: pg.Client, key: string, windowSeconds: number, max: number) =>
    c.query<{ allowed: boolean; retry_after_seconds: number }>(
      "select * from rate_limit_hit($1, $2, $3)",
      [key, windowSeconds, max],
    );

  it("allows up to the limit, then refuses, and reports a wait inside the window", async () => {
    await withClient(db.user, async (c) => {
      const key = `t:${randomUUID()}`;
      const seen: boolean[] = [];
      for (let i = 0; i < 4; i += 1) seen.push((await hit(c, key, 60, 3)).rows[0]?.allowed ?? true);
      expect(seen).toEqual([true, true, true, false]);
      const refused = (await hit(c, key, 60, 3)).rows[0];
      expect(refused?.allowed).toBe(false);
      expect(refused?.retry_after_seconds).toBeGreaterThan(0);
      expect(refused?.retry_after_seconds).toBeLessThanOrEqual(60);
    });
  });

  it("keeps keys apart", async () => {
    await withClient(db.user, async (c) => {
      const a = `t:${randomUUID()}`;
      const b = `t:${randomUUID()}`;
      await hit(c, a, 60, 1);
      expect((await hit(c, a, 60, 1)).rows[0]?.allowed).toBe(false);
      expect((await hit(c, b, 60, 1)).rows[0]?.allowed).toBe(true);
    });
  });

  it("starts a new window once the old one has run out", async () => {
    const key = `t:${randomUUID()}`;
    await withClient(db.user, async (c) => {
      await hit(c, key, 60, 1);
      expect((await hit(c, key, 60, 1)).rows[0]?.allowed).toBe(false);
    });
    await withClient(db.admin, (c) =>
      c.query("update rate_limits set window_start = now() - interval '2 minutes' where key = $1", [
        key,
      ]),
    );
    await withClient(db.user, async (c) => {
      expect((await hit(c, key, 60, 1)).rows[0]?.allowed).toBe(true);
    });
  });

  it("counts parallel callers exactly: only max of 20 are let in", async () => {
    const key = `t:${randomUUID()}`;
    const pool = new pg.Pool({ ...db.user, max: 10 });
    try {
      const results = await Promise.all(
        Array.from({ length: 20 }, async () => {
          const r = await pool.query<{ allowed: boolean }>(
            "select * from rate_limit_hit($1, 60, 5)",
            [key],
          );
          return r.rows[0]?.allowed ?? false;
        }),
      );
      expect(results.filter(Boolean)).toHaveLength(5);
    } finally {
      await pool.end();
    }
  });

  it("refuses bad arguments", async () => {
    await withClient(db.user, async (c) => {
      for (const args of [
        ["", 60, 1],
        ["x".repeat(201), 60, 1],
        ["k", 0, 1],
        ["k", 86401, 1],
        ["k", 60, 0],
        ["k", 60, 100001],
      ] as const) {
        expect(await code(hit(c, args[0], args[1], args[2]))).toBe("22023");
      }
    });
  });

  it("app_user cannot read or write the table directly", async () => {
    await withClient(db.user, async (c) => {
      expect(await code(c.query("select * from rate_limits"))).toBe("42501");
      expect(await code(c.query("insert into rate_limits values ('x', now(), 0)"))).toBe("42501");
      expect(await code(c.query("update rate_limits set hits = 0"))).toBe("42501");
      expect(await code(c.query("delete from rate_limits"))).toBe("42501");
    });
  });
});
