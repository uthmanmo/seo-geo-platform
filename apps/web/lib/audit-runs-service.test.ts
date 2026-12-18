import { describe, expect, it } from "vitest";
import {
  ActiveRunExistsError,
  BadIdempotencyKeyError,
  SiteNotVerifiedError,
} from "@seo-geo/db/sites";
import { TenantError } from "@seo-geo/tenancy";
import {
  cancelAudit,
  mapCancelError,
  mapStartError,
  startAudit,
  type StartAuditDeps,
} from "./audit-runs-service";
import { RULES } from "./rate-limits";

const SITE = "11111111-1111-4111-8111-111111111111";
const U = "22222222-2222-4222-8222-222222222222";
const W = "33333333-3333-4333-8333-333333333333";

const deps = (over: Partial<StartAuditDeps> & { fail?: Error } = {}) => {
  const calls: string[] = [];
  const d: StartAuditDeps = {
    limit: () => {
      calls.push("limit");
      return Promise.resolve(true);
    },
    exec: (_u, _w, work) => {
      calls.push("exec");
      if (over.fail !== undefined) return Promise.reject(over.fail);
      // A fake client: the service only passes it on to createAuditRun, which we stub via the query log.
      return work({
        query: (sql: string) => {
          calls.push(sql.trim().split(/\s+/).slice(0, 3).join(" "));
          if (sql.includes("select id, status")) return Promise.resolve({ rows: [] });
          if (sql.includes("insert into sv_audit_runs"))
            return Promise.resolve({ rows: [{ id: "run-1", status: "queued" }] });
          return Promise.resolve({ rows: [] });
        },
      } as never);
    },
    ...over,
  };
  return { d, calls };
};

describe("mapStartError", () => {
  it("maps every known error to a fixed code and everything else to generic", () => {
    expect(mapStartError(new TenantError("forbidden"))).toBe("forbidden");
    expect(mapStartError(new SiteNotVerifiedError())).toBe("site_not_verified");
    expect(mapStartError(new ActiveRunExistsError())).toBe("active_run_exists");
    expect(mapStartError(new BadIdempotencyKeyError())).toBe("invalid");
    expect(mapStartError({ code: "42501" })).toBe("forbidden");
    expect(mapStartError(new Error("connection string postgres://secret"))).toBe("generic");
    expect(mapStartError(undefined)).toBe("generic");
  });
});

describe("startAudit", () => {
  const key = "key-0123456789";
  it("creates a run and reports created", async () => {
    const { d, calls } = deps();
    expect(await startAudit(U, W, SITE, key, d)).toEqual({
      ok: true,
      runId: "run-1",
      created: true,
    });
    expect(calls[0]).toBe("limit");
    expect(calls).toContain("insert into audit_log");
  });
  it("refuses a bad site id before anything else", async () => {
    const { d, calls } = deps();
    expect(await startAudit(U, W, "not-a-uuid", key, d)).toEqual({ ok: false, error: "invalid" });
    expect(calls).toEqual([]);
  });
  it("a bad key is invalid and nothing is written", async () => {
    const { d, calls } = deps();
    expect(await startAudit(U, W, SITE, "bad key", d)).toEqual({ ok: false, error: "invalid" });
    expect(calls).not.toContain("insert into sv_audit_runs");
  });
  it("over the limit: rate_limited and the database is never touched", async () => {
    const { d, calls } = deps({ limit: () => Promise.resolve(false) });
    expect(await startAudit(U, W, SITE, key, d)).toEqual({ ok: false, error: "rate_limited" });
    expect(calls).toEqual([]);
  });
  it("a role below admin is forbidden", async () => {
    const { d } = deps({ fail: new TenantError("forbidden") });
    expect(await startAudit(U, W, SITE, key, d)).toEqual({ ok: false, error: "forbidden" });
  });
  it("database errors become fixed codes without their message", async () => {
    for (const [fail, error] of [
      [new SiteNotVerifiedError(), "site_not_verified"],
      [new ActiveRunExistsError(), "active_run_exists"],
      [new Error("password=hunter2"), "generic"],
    ] as const) {
      const out = await startAudit(U, W, SITE, key, deps({ fail }).d);
      expect(out).toEqual({ ok: false, error });
    }
  });
  it("the rule is per hour and the numbers are marked for review", () => {
    expect(RULES.auditStart).toEqual({ name: "audit.start", windowSeconds: 3600, max: 10 });
  });
});

describe("cancelAudit", () => {
  const RUN = "44444444-4444-4444-8444-444444444444";
  const withOutcome = (outcome: string): StartAuditDeps => ({
    exec: (_u, _w, work) =>
      work({
        query: () => Promise.resolve({ rows: [{ outcome }] }),
      } as never),
  });

  it("returns the database outcome for owner or admin", async () => {
    expect(await cancelAudit(U, W, SITE, RUN, withOutcome("canceled"))).toEqual({
      ok: true,
      outcome: "canceled",
    });
    expect(await cancelAudit(U, W, SITE, RUN, withOutcome("cancel_requested"))).toEqual({
      ok: true,
      outcome: "cancel_requested",
    });
    expect(await cancelAudit(U, W, SITE, RUN, withOutcome("finished"))).toEqual({
      ok: true,
      outcome: "finished",
    });
  });

  it("answers not_found when no run matches the selected site and workspace", async () => {
    const noMatch: StartAuditDeps = {
      exec: (_userId, _workspaceId, work) =>
        work({ query: () => Promise.resolve({ rows: [] }) } as never),
    };
    expect(await cancelAudit(U, W, SITE, RUN, noMatch)).toEqual({
      ok: false,
      error: "not_found",
    });
  });

  it("rejects a bad id before touching the database", async () => {
    let called = false;
    const r = await cancelAudit(U, W, SITE, "not-a-uuid", {
      exec: () => {
        called = true;
        return Promise.reject(new Error("must not run"));
      },
    });
    expect(r).toEqual({ ok: false, error: "invalid" });
    expect(called).toBe(false);
  });

  it("maps a refusal to forbidden and any other error to generic, never the message", async () => {
    expect(mapCancelError(new TenantError("forbidden"))).toBe("forbidden");
    expect(mapCancelError({ code: "42501" })).toBe("forbidden");
    const r = await cancelAudit(U, W, SITE, RUN, {
      exec: () => Promise.reject(new Error("postgres://user:secret@host")),
    });
    expect(r).toEqual({ ok: false, error: "generic" });
    expect(JSON.stringify(r)).not.toContain("secret");
  });
});
