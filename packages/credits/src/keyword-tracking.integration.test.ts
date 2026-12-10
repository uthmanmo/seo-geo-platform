import { randomUUID } from "node:crypto";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createMigratedDatabase,
  startTestCluster,
  type TestCluster,
  type TestDatabase,
} from "@seo-geo/db/test-db";
import { KeywordTracking, type KeywordChecker } from "./keyword-tracking.ts";

let cluster: TestCluster;
let db: TestDatabase;
let app: pg.Pool;
let admin: pg.Pool;
let kw: KeywordTracking;

beforeAll(async () => {
  cluster = await startTestCluster();
  db = await createMigratedDatabase(cluster);
  app = new pg.Pool({ ...db.user, max: 6 });
  admin = new pg.Pool({ ...db.admin, max: 2 });
  kw = new KeywordTracking({ pool: app, limits: { basic: 0, pro: 2, agency: 5 } });
}, 120_000);
afterAll(async () => {
  await app.end();
  await admin.end();
  await db.drop();
  await cluster.stop();
});

const newWorkspace = async (slug: string): Promise<string> => {
  const uid = randomUUID();
  const wid = randomUUID();
  await admin.query("insert into users (id, email) values ($1, $2)", [
    uid,
    `u-${uid}@example.test`,
  ]);
  await admin.query("insert into workspaces (id, name, slug, created_by) values ($1,'W',$2,$3)", [
    wid,
    slug,
    uid,
  ]);
  return wid;
};
const input = (keyword: string) => ({ keyword, lang: "ar", country: "SA", domain: "example.com" });

function checker(
  positions: Record<string, number | null | "fail">,
): KeywordChecker & { calls: number } {
  const c = {
    source: "fake" as const,
    calls: 0,
    position: ({ keyword }: { keyword: string }): Promise<number | null> => {
      c.calls += 1;
      const p = positions[keyword];
      if (p === "fail" || p === undefined) return Promise.reject(new Error("upstream"));
      return Promise.resolve(p);
    },
  };
  return c;
}

describe("tracked keywords", () => {
  it("refuses bad input and a plan with no keywords, enforces the plan limit", async () => {
    const w = await newWorkspace("kw-limit");
    expect(await kw.addKeyword(w, "basic", input("seo tools"))).toEqual({
      ok: false,
      reason: "plan_has_no_keywords",
    });
    expect(await kw.addKeyword(w, "unknown-plan", input("seo tools"))).toEqual({
      ok: false,
      reason: "plan_has_no_keywords",
    });
    for (const bad of [
      { ...input("a") },
      { ...input("seo tools"), lang: "fr" },
      { ...input("seo tools"), country: "sa" },
      { ...input("seo tools"), domain: "not a domain" },
      { ...input("seo tools"), domain: "localhost" },
      { ...input("seo tools"), domain: "https://example.com" },
    ]) {
      expect(await kw.addKeyword(w, "pro", bad)).toEqual({ ok: false, reason: "invalid" });
    }
    expect((await kw.addKeyword(w, "pro", input("one"))).ok).toBe(true);
    expect((await kw.addKeyword(w, "pro", input("two"))).ok).toBe(true);
    expect(await kw.addKeyword(w, "pro", input("three"))).toEqual({
      ok: false,
      reason: "keyword_limit",
    });
  });

  it("parallel adds never go over the limit", async () => {
    const w = await newWorkspace("kw-parallel");
    const results = await Promise.all(
      ["a1", "a2", "a3", "a4", "a5", "a6", "a7"].map((k) => kw.addKeyword(w, "agency", input(k))),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect(await kw.listKeywords(w)).toHaveLength(5);
  });

  it("switching off frees a slot, switching on counts against the limit, nothing is deleted", async () => {
    const w = await newWorkspace("kw-toggle");
    const a = await kw.addKeyword(w, "pro", input("first"));
    const b = await kw.addKeyword(w, "pro", input("second"));
    if (!a.ok || !b.ok) throw new Error("add");
    expect(await kw.setActive(w, "pro", a.id, false)).toEqual({ ok: true });
    const c = await kw.addKeyword(w, "pro", input("third"));
    expect(c.ok).toBe(true);
    expect(await kw.setActive(w, "pro", a.id, true)).toEqual({
      ok: false,
      reason: "keyword_limit",
    });
    expect(await kw.setActive(w, "pro", randomUUID(), false)).toEqual({
      ok: false,
      reason: "not_found",
    });
    expect(await kw.listKeywords(w)).toHaveLength(3);
  });

  it("one workspace never sees or changes another's keywords or ranks", async () => {
    const w1 = await newWorkspace("kw-iso-1");
    const w2 = await newWorkspace("kw-iso-2");
    const a = await kw.addKeyword(w1, "pro", input("mine"));
    if (!a.ok) throw new Error("add");
    expect(await kw.listKeywords(w2)).toEqual([]);
    expect(await kw.setActive(w2, "pro", a.id, false)).toEqual({ ok: false, reason: "not_found" });
    await kw.runWeek(w1, {
      plan: "pro",
      checker: checker({ mine: 3 }),
      at: new Date("2026-12-10T05:00:00Z"),
    });
    expect(await kw.ranks(w2)).toEqual([]);
    expect(await kw.ranks("not-a-uuid")).toEqual([]);
  });
});

describe("weekly pass on fake data", () => {
  it("stores one rank per keyword and week, runs twice safely, and keeps a not-ranked result", async () => {
    const w = await newWorkspace("kw-run");
    await kw.addKeyword(w, "pro", input("ranked"));
    await kw.addKeyword(w, "pro", input("absent"));
    const at = new Date("2026-12-10T05:00:00Z");
    const first = checker({ ranked: 4, absent: null });
    expect(await kw.runWeek(w, { plan: "pro", checker: first, at })).toEqual({
      week: "2026-W50",
      stored: 2,
      alreadyDone: 0,
      failed: 0,
    });
    const second = checker({ ranked: 9, absent: 1 });
    expect(await kw.runWeek(w, { plan: "pro", checker: second, at })).toEqual({
      week: "2026-W50",
      stored: 0,
      alreadyDone: 2,
      failed: 0,
    });
    expect(second.calls).toBe(0);
    const ranks = await kw.ranks(w);
    expect(ranks.map((r) => r.position).sort()).toEqual([4, null].sort());
    const src = await admin.query<{ source: string }>(
      "select distinct source from keyword_ranks where workspace_id = $1",
      [w],
    );
    expect(src.rows).toEqual([{ source: "fake" }]);
  });

  it("a failing or out-of-range check stores nothing for that keyword and the others go on", async () => {
    const w = await newWorkspace("kw-fail");
    await kw.addKeyword(w, "pro", input("good"));
    await kw.addKeyword(w, "pro", input("bad"));
    const at = new Date("2026-12-10T05:00:00Z");
    expect(
      await kw.runWeek(w, { plan: "pro", checker: checker({ good: 2, bad: "fail" }), at }),
    ).toMatchObject({ stored: 1, failed: 1 });
    expect(
      await kw.runWeek(w, { plan: "pro", checker: checker({ good: 2, bad: 0 }), at }),
    ).toMatchObject({ stored: 0, failed: 1, alreadyDone: 1 });
    expect(
      await kw.runWeek(w, { plan: "pro", checker: checker({ good: 2, bad: 5 }), at }),
    ).toMatchObject({ stored: 1, alreadyDone: 1 });
  });

  it("a plan without keywords and an inactive keyword are never checked", async () => {
    const w = await newWorkspace("kw-none");
    const k = await kw.addKeyword(w, "pro", input("off"));
    if (!k.ok) throw new Error("add");
    await kw.setActive(w, "pro", k.id, false);
    const c = checker({ off: 1 });
    const at = new Date("2026-12-10T05:00:00Z");
    expect(await kw.runWeek(w, { plan: "pro", checker: c, at })).toMatchObject({ stored: 0 });
    expect(await kw.runWeek(w, { plan: "basic", checker: c, at })).toMatchObject({ stored: 0 });
    expect(c.calls).toBe(0);
  });

  it("history: newest week first and limited per keyword", async () => {
    const w = await newWorkspace("kw-hist");
    await kw.addKeyword(w, "pro", input("hist"));
    for (const [d, p] of [
      ["2026-12-01", 8],
      ["2026-12-08", 5],
      ["2026-12-15", 3],
    ] as const) {
      await kw.runWeek(w, {
        plan: "pro",
        checker: checker({ hist: p }),
        at: new Date(`${d}T05:00:00Z`),
      });
    }
    const all = await kw.ranks(w);
    expect(all.map((r) => r.week)).toEqual(["2026-W51", "2026-W50", "2026-W49"]);
    expect((await kw.ranks(w, 2)).map((r) => r.position)).toEqual([3, 5]);
  });
});

describe("database guards", () => {
  it("ranks are append-only", async () => {
    const w = await newWorkspace("kw-guard");
    await kw.addKeyword(w, "pro", input("g"));
    await kw.runWeek(w, {
      plan: "pro",
      checker: checker({ g: 2 }),
      at: new Date("2026-12-10T05:00:00Z"),
    });
    await expect(app.query("update keyword_ranks set position = 1")).rejects.toThrow();
    await expect(admin.query("delete from keyword_ranks")).rejects.toThrow();
  });
  it("app_user cannot rewrite a keyword's text or domain", async () => {
    const w = await newWorkspace("kw-cols");
    await kw.addKeyword(w, "pro", input("fixed"));
    await expect(app.query("update tracked_keywords set domain = 'evil.test'")).rejects.toThrow(
      /permission denied/,
    );
    await expect(app.query("delete from tracked_keywords")).rejects.toThrow(/permission denied/);
  });
});
