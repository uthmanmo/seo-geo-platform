import { describe, expect, it, vi } from "vitest";
import type { PgBoss } from "pg-boss";
import {
  parseAuditJobData,
  reaperAgeSeconds,
  markRetentionEligibleRuns,
  reapStuckRuns,
  registerWorkers,
  type AuditService,
} from "./handlers.js";
import { AUDIT_QUEUE, DISPATCH_QUEUE, REAPER_QUEUE, RETENTION_QUEUE } from "./queues.js";

const WS = "11111111-1111-4111-8111-111111111111";
const RUN = "22222222-2222-4222-8222-222222222222";

type Handler = (jobs: { data: unknown }[]) => Promise<unknown>;

function fakeBoss() {
  const handlers = new Map<string, Handler>();
  const boss = {
    work: (name: string, fn: Handler) => {
      handlers.set(name, fn);
      return Promise.resolve("w");
    },
    schedule: () => Promise.resolve(),
  } as unknown as PgBoss;
  return { boss, handlers };
}

const ledger = { expireStale: () => Promise.resolve({ expired: 0, skipped: 0 }) };

describe("audit worker registration", () => {
  it("is not registered when audit is absent or disabled", async () => {
    const a = fakeBoss();
    await registerWorkers(a.boss, { ledger });
    expect(a.handlers.has(AUDIT_QUEUE.name)).toBe(false);
    const b = fakeBoss();
    const audit: AuditService = { enabled: false, run: vi.fn() };
    await registerWorkers(b.boss, { ledger, audit });
    expect(b.handlers.has(AUDIT_QUEUE.name)).toBe(false);
  });

  it("runs good payloads and rejects bad ones when enabled", async () => {
    const run = vi.fn(() => Promise.resolve());
    const f = fakeBoss();
    await registerWorkers(f.boss, { ledger, audit: { enabled: true, run } });
    const h = f.handlers.get(AUDIT_QUEUE.name);
    expect(h).toBeDefined();
    await h?.([{ data: { workspaceId: WS, runId: RUN } }]);
    expect(run).toHaveBeenCalledWith({ workspaceId: WS, runId: RUN });
    await expect(h?.([{ data: { workspaceId: WS, runId: "x" } }])).rejects.toThrow("bad audit");
    expect(run).toHaveBeenCalledTimes(1);
  });

  it("parses only well-formed payloads", () => {
    expect(parseAuditJobData(null)).toBeNull();
    expect(parseAuditJobData({ workspaceId: WS })).toBeNull();
    expect(parseAuditJobData({ workspaceId: WS, runId: RUN })).toEqual({
      workspaceId: WS,
      runId: RUN,
    });
  });

  it("schedules the dispatch job only when dispatch config is given, with the config's cron", async () => {
    const schedules: string[][] = [];
    const works: string[] = [];
    const boss = {
      work: (name: string) => (works.push(name), Promise.resolve("w")),
      schedule: (name: string, cron: string) => (schedules.push([name, cron]), Promise.resolve()),
    } as unknown as PgBoss;
    await registerWorkers(boss, { ledger });
    expect(works).not.toContain(DISPATCH_QUEUE.name);
    expect(schedules.map((s) => s[0])).not.toContain(DISPATCH_QUEUE.name);
    await registerWorkers(boss, {
      ledger,
      dispatch: {
        cron: "*/7 * * * *",
        minAgeSeconds: 1,
        limit: 1,
        list: () => Promise.resolve([]),
      },
    });
    expect(works).toContain(DISPATCH_QUEUE.name);
    expect(schedules).toContainEqual([DISPATCH_QUEUE.name, "*/7 * * * *"]);
  });

  it("schedules the reaper only when reaper config is given, with the config's cron", async () => {
    const schedules: string[][] = [];
    const works: string[] = [];
    const boss = {
      work: (name: string) => (works.push(name), Promise.resolve("w")),
      schedule: (name: string, cron: string) => (schedules.push([name, cron]), Promise.resolve()),
    } as unknown as PgBoss;
    await registerWorkers(boss, { ledger });
    expect(works).not.toContain(REAPER_QUEUE.name);
    await registerWorkers(boss, {
      ledger,
      reaper: { cron: "*/9 * * * *", marginSeconds: 1, limit: 1, reap: () => Promise.resolve(0) },
    });
    expect(works).toContain(REAPER_QUEUE.name);
    expect(schedules).toContainEqual([REAPER_QUEUE.name, "*/9 * * * *"]);
  });

  it("the reaper age is the audit job expiry plus the margin, and a bad margin reaps nothing", async () => {
    const seen: number[][] = [];
    const reap = (age: number, limit: number) => (seen.push([age, limit]), Promise.resolve(2));
    expect(reaperAgeSeconds(7)).toBe(AUDIT_QUEUE.expireInSeconds + 7);
    expect(await reapStuckRuns({ marginSeconds: 7, limit: 5, reap })).toBe(2);
    expect(seen).toEqual([[AUDIT_QUEUE.expireInSeconds + 7, 5]]);
    await expect(reapStuckRuns({ marginSeconds: -1, limit: 5, reap })).rejects.toThrow();
    await expect(reapStuckRuns({ marginSeconds: Number.NaN, limit: 5, reap })).rejects.toThrow();
    expect(seen).toHaveLength(1);
  });
});

describe("retention marking job", () => {
  it("passes the configured age and limit, and returns the count", async () => {
    const mark = vi.fn(() => Promise.resolve(3));
    expect(await markRetentionEligibleRuns({ ageDays: 90, limit: 50, mark })).toBe(3);
    expect(mark).toHaveBeenCalledWith(90, 50);
  });
  it("refuses a bad age or limit before anything is marked", async () => {
    const mark = vi.fn(() => Promise.resolve(0));
    for (const ageDays of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])
      await expect(markRetentionEligibleRuns({ ageDays, limit: 10, mark })).rejects.toThrow();
    for (const limit of [0, -1, 2.5, Number.NaN])
      await expect(markRetentionEligibleRuns({ ageDays: 90, limit, mark })).rejects.toThrow();
    expect(mark).not.toHaveBeenCalled();
  });
  it("is registered only when a config is given", async () => {
    const off = fakeBoss();
    await registerWorkers(off.boss, { ledger });
    expect(off.handlers.has(RETENTION_QUEUE.name)).toBe(false);
    const on = fakeBoss();
    await registerWorkers(on.boss, {
      ledger,
      retention: { cron: "0 3 * * *", ageDays: 90, limit: 10, mark: () => Promise.resolve(0) },
    });
    expect(on.handlers.has(RETENTION_QUEUE.name)).toBe(true);
  });
});
