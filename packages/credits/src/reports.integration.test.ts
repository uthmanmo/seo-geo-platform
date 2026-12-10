import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { Ledger } from "./ledger.ts";
import { Reports } from "./reports.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let ledger: Ledger;
let reports: Reports;
let actor: string;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 8 });
  admin = new pg.Pool({ ...db.admin, max: 2 });
  ledger = new Ledger({ pool: app });
  reports = new Reports({ pool: app, ledger, prices: { site: 10, competitor: 25 } });
  actor = randomUUID();
  await admin.query("insert into users (id, email) values ($1, $2)", [
    actor,
    `a-${actor}@example.test`,
  ]);
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

let n = 0;
const newWorkspace = async (credits: number): Promise<string> => {
  const wid = randomUUID();
  await admin.query("insert into workspaces (id, name, slug, created_by) values ($1,'W',$2,$3)", [
    wid,
    `r-${String(n++)}`,
    actor,
  ]);
  if (credits > 0)
    await ledger.grant(wid, { amount: credits, key: `seed:${wid}`, actorUserId: actor });
  return wid;
};

const fakeSite = () => ({
  source: "fake" as const,
  result: { score: 72, issues: [{ code: "title_missing", count: 3 }] },
});
const req = (kind: string) => ({
  reportId: randomUUID(),
  kind,
  lang: "ar",
  params: { domain: "example.com" },
  createdBy: actor,
  generate: () => Promise.resolve(fakeSite()),
});

describe("generate", () => {
  it("stores the report and charges the price once", async () => {
    const w = await newWorkspace(100);
    const r = await reports.generate(w, req("site"));
    if (!r.ok) throw new Error("refused");
    expect(r.replay).toBe(false);
    expect(r.report.kind).toBe("site");
    expect(r.report.credits).toBe(10);
    expect(r.report.source).toBe("fake");
    expect(r.report.result).toEqual(fakeSite().result);
    expect(await ledger.balance(w)).toBe(90);
  });

  it("a repeated request returns the stored report and never generates or charges again", async () => {
    const w = await newWorkspace(100);
    let calls = 0;
    const input = {
      ...req("competitor"),
      generate: () => {
        calls += 1;
        return Promise.resolve({ source: "fake" as const, result: { overlap: [1, 2] } });
      },
    };
    const first = await reports.generate(w, input);
    const second = await reports.generate(w, input);
    if (!first.ok || !second.ok) throw new Error("refused");
    expect(second.replay).toBe(true);
    expect(second.report.id).toBe(first.report.id);
    expect(calls).toBe(1);
    expect(await ledger.balance(w)).toBe(75);
  });

  it("refuses unknown kinds and bad input before touching credits", async () => {
    const w = await newWorkspace(50);
    expect(await reports.generate(w, req("unknown"))).toEqual({
      ok: false,
      reason: "unknown_kind",
    });
    for (const bad of [
      { ...req("site"), reportId: "nope" },
      { ...req("site"), lang: "fr" },
      { ...req("site"), params: [1] as never },
      { ...req("site"), createdBy: "not-a-uuid" },
    ]) {
      expect(await reports.generate(w, bad)).toEqual({ ok: false, reason: "invalid" });
    }
    expect(await ledger.balance(w)).toBe(50);
    expect(await reports.list(w)).toEqual([]);
  });

  it("a generator failure releases everything and stores nothing; a retry can succeed", async () => {
    const w = await newWorkspace(30);
    const id = randomUUID();
    await expect(
      reports.generate(w, {
        ...req("site"),
        reportId: id,
        generate: () => Promise.reject(new Error("crawl down")),
      }),
    ).rejects.toThrow("crawl down");
    expect(await ledger.balance(w)).toBe(30);
    expect(await ledger.reservedTotal(w)).toBe(0);
    expect(await reports.get(w, id)).toBeNull();
    const retry = await reports.generate(w, { ...req("site"), reportId: id });
    if (!retry.ok) throw new Error("refused");
    expect(await ledger.balance(w)).toBe(20);
  });

  it("a bad generator result is released and rejected", async () => {
    const w = await newWorkspace(30);
    await expect(
      reports.generate(w, {
        ...req("site"),
        generate: () => Promise.resolve({ source: "fake" as const, result: "text" as never }),
      }),
    ).rejects.toThrow(RangeError);
    expect(await ledger.balance(w)).toBe(30);
    expect(await reports.list(w)).toEqual([]);
  });

  it("insufficient credits propagate and store nothing", async () => {
    const w = await newWorkspace(5);
    await expect(reports.generate(w, req("site"))).rejects.toThrow(/insufficient/);
    expect(await reports.list(w)).toEqual([]);
    expect(await ledger.balance(w)).toBe(5);
  });

  it("list is newest first, capped, and scoped to the workspace", async () => {
    const w1 = await newWorkspace(100);
    const w2 = await newWorkspace(100);
    for (let i = 0; i < 3; i += 1) await reports.generate(w1, req("site"));
    await reports.generate(w2, req("site"));
    expect(await reports.list(w1)).toHaveLength(3);
    expect(await reports.list(w1, 2)).toHaveLength(2);
    expect(await reports.list(w2)).toHaveLength(1);
    const [r1] = await reports.list(w1);
    expect(await reports.get(w2, r1?.id ?? "")).toBeNull();
    expect(await reports.get(w1, "not-a-uuid")).toBeNull();
  });
});

describe("database guards", () => {
  it("reports are append-only and app_user cannot rewrite or delete them", async () => {
    const w = await newWorkspace(50);
    await reports.generate(w, req("site"));
    await expect(app.query("update reports set credits = 0")).rejects.toThrow();
    await expect(admin.query("delete from reports")).rejects.toThrow();
    await expect(
      app.query(
        "insert into reports (id, workspace_id, kind, lang, params, result, credits, source) values (gen_random_uuid(), $1, 'site', 'ar', '{}', '{}', 0, 'fake')",
        [randomUUID()],
      ),
    ).rejects.toThrow();
  });
});
