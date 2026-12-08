import { describe, expect, it } from "vitest";
import {
  AUDIT_CRAWL_ENABLED,
  runAuditJob,
  type AuditJobOptions,
  type QueuedRun,
} from "./audit-job.js";
import type { AuditSink, FindingRecord, PageFetcher } from "./audit-runner.js";

function harness(run: QueuedRun | null, over: Partial<AuditJobOptions> = {}) {
  const calls = {
    fetched: [] as string[],
    log: [] as string[],
    findings: [] as FindingRecord[],
    finish: undefined as unknown,
  };
  const sink: AuditSink = {
    start: () => {
      calls.log.push("start");
      return Promise.resolve();
    },
    add: (f) => {
      calls.findings.push(...f);
      return Promise.resolve();
    },
    finish: (r) => {
      calls.log.push("finish");
      calls.finish = r;
      return Promise.resolve();
    },
  };
  const fetchPage: PageFetcher = (url) => {
    calls.fetched.push(url);
    const path = new URL(url).pathname;
    return Promise.resolve(
      path === "/robots.txt"
        ? { status: 404, contentType: "text/plain", body: "", url }
        : {
            status: 200,
            contentType: "text/html",
            body: '<html lang="en"><head><title>t</title></head></html>',
            url,
          },
    );
  };
  const opts: AuditJobOptions = {
    enabled: true,
    claim: () => Promise.resolve(run),
    makeSink: () => sink,
    fetchPage,
    productToken: "TestOnlyPlaceholderBot",
    maxPages: 5,
    maxDepth: 2,
    ...over,
  };
  return { opts, calls };
}
const RUN: QueuedRun = { runId: "r1", domain: "a.example.test", siteVerified: true };

describe("runAuditJob", () => {
  it("is off by default: the shipped switch is false and a disabled job touches nothing", async () => {
    expect(AUDIT_CRAWL_ENABLED).toBe(false);
    let claimed = false;
    const h = harness(RUN, {
      enabled: AUDIT_CRAWL_ENABLED,
      claim: () => ((claimed = true), Promise.resolve(RUN)),
    });
    expect(await runAuditJob(h.opts)).toEqual({ outcome: "disabled" });
    expect(claimed).toBe(false);
    expect(h.calls.fetched).toEqual([]);
  });
  it("refuses bad settings before claiming anything", async () => {
    for (const [over, reason] of [
      [{ productToken: "" }, "product_token"],
      [{ productToken: "bad token!" }, "product_token"],
      [{ maxPages: 0 }, "max_pages"],
      [{ maxPages: 1001 }, "max_pages"],
      [{ maxPages: 1.5 }, "max_pages"],
      [{ maxDepth: 11 }, "max_depth"],
      [{ maxDepth: Number.NaN }, "max_depth"],
    ] as const) {
      const h = harness(RUN, over);
      expect(await runAuditJob(h.opts)).toEqual({ outcome: "bad_settings", reason });
      expect(h.calls.fetched).toEqual([]);
    }
  });
  it("does nothing when no run is queued", async () => {
    const h = harness(null);
    expect(await runAuditJob(h.opts)).toEqual({ outcome: "nothing_to_do" });
    expect(h.calls.log).toEqual([]);
  });
  it("a run whose site is no longer verified fails without any fetch", async () => {
    const h = harness({ ...RUN, siteVerified: false });
    expect(await runAuditJob(h.opts)).toEqual({
      outcome: "refused",
      runId: "r1",
      reason: "site_not_verified",
    });
    expect(h.calls.fetched).toEqual([]);
    expect(h.calls.finish).toEqual({
      status: "failed",
      pagesFound: 0,
      failureCode: "site_not_verified",
    });
  });
  it("refuses a stored domain that is not a plain host, with no fetch", async () => {
    for (const domain of ["127.0.0.1:8080", "a.com/x", "localhost", "a b.com", "https://a.com"]) {
      const h = harness({ ...RUN, domain });
      const out = await runAuditJob(h.opts);
      expect(out).toMatchObject({ outcome: "refused", reason: "bad_domain" });
      expect(h.calls.fetched).toEqual([]);
    }
  });
  it("a verified site is crawled over https on its own host only", async () => {
    const h = harness(RUN);
    const out = await runAuditJob(h.opts);
    expect(out).toMatchObject({ outcome: "ran", runId: "r1", summary: { status: "completed" } });
    expect(h.calls.fetched).toEqual([
      "https://a.example.test/robots.txt",
      "https://a.example.test/",
    ]);
  });
});

describe("runAuditJob credits", () => {
  const hooks = (ok = true) => {
    const log: string[] = [];
    return {
      log,
      credits: {
        reserve: (id: string, n: number) => {
          log.push(`reserve:${id}:${String(n)}`);
          return Promise.resolve(ok);
        },
        settle: (id: string, n: number) => {
          log.push(`settle:${id}:${String(n)}`);
          return Promise.resolve();
        },
      },
    };
  };
  it("reserves the page cap, crawls, then settles the analyzed count", async () => {
    const h = hooks();
    const { opts } = harness(RUN, { credits: h.credits, maxPages: 3 });
    const r = await runAuditJob(opts);
    expect(r.outcome).toBe("ran");
    expect(h.log[0]).toBe("reserve:r1:3");
    expect(h.log[1]).toMatch(/^settle:r1:[1-3]$/);
  });
  it("refuses with insufficient_credits and fetches nothing", async () => {
    const h = hooks(false);
    const { opts, calls } = harness(RUN, { credits: h.credits });
    const r = await runAuditJob(opts);
    expect(r).toEqual({ outcome: "refused", runId: "r1", reason: "insufficient_credits" });
    expect(calls.fetched).toEqual([]);
    expect(h.log).toEqual(["reserve:r1:5"]);
    expect(calls.finish).toMatchObject({ status: "failed", failureCode: "insufficient_credits" });
  });
  it("settles 0 when the run is canceled", async () => {
    const h = hooks();
    const { opts } = harness(RUN, { credits: h.credits, shouldStop: () => true });
    await runAuditJob(opts);
    expect(h.log).toContain("settle:r1:0");
  });
  it("settles 0 and rethrows when the crawl throws", async () => {
    const h = hooks();
    const { opts } = harness(RUN, {
      credits: h.credits,
      makeSink: () => {
        throw new Error("boom");
      },
    });
    await expect(runAuditJob(opts)).rejects.toThrow("boom");
    expect(h.log).toContain("settle:r1:0");
  });
  it("does not reserve for an unverified site", async () => {
    const h = hooks();
    const { opts } = harness({ ...RUN, siteVerified: false }, { credits: h.credits });
    await runAuditJob(opts);
    expect(h.log).toEqual([]);
  });
});
