import { describe, expect, it } from "vitest";
import { defaultAuditWiring, startWorker } from "./worker.js";

// WO-P1-01D: the shipped wiring and the readiness guard. No database is needed: the guard runs
// before the worker opens any connection, and the connection below points nowhere.
const NOWHERE = { host: "127.0.0.1", port: 1, user: "x", password: "x", database: "x" };

describe("default audit wiring", () => {
  it("crawling off (the shipped default): disabled, no identity, and a fetcher that refuses to run", async () => {
    const w = defaultAuditWiring({}, false);
    expect(w.enabled).toBe(false);
    expect(w.productToken).toBe("");
    await expect(w.fetchPage("https://a.example.test/")).rejects.toThrow("crawling is off");
  });

  it("crawling off ignores crawler variables (nothing is read into a live wiring)", () => {
    const w = defaultAuditWiring({ CRAWLER_NAME: "SomeBot" }, false);
    expect(w.enabled).toBe(false);
    expect(w.productToken).toBe("");
  });

  it("crawling on with valid settings builds the wiring from the settings", () => {
    const w = defaultAuditWiring(
      {
        CRAWLER_NAME: "SomeBot",
        CRAWLER_INFO_URL: "https://crawler.example-owner.io/about",
        AUDIT_MAX_PAGES: "20",
        AUDIT_MAX_DEPTH: "2",
        AUDIT_FETCH_TIMEOUT_MS: "8000",
        AUDIT_MAX_BYTES: "500000",
      },
      true,
    );
    expect(w.enabled).toBe(true);
    expect(w.productToken).toBe("SomeBot");
    expect(w.maxPages).toBe(20);
    expect(w.minDelayMs).toBe(1000);
    expect(w.maxRunMs).toBe(900_000);
  });
});

describe("readiness guard", () => {
  it("refuses to start with crawling on and settings missing: variable names only", async () => {
    const secretLike = "TOPSECRETVALUE-77";
    const err = await startWorker(NOWHERE, {
      crawlEnabled: true,
      env: { CRAWLER_INFO_URL: `http://${secretLike}.io/` },
    }).then(
      () => null,
      (e: unknown) => e as Error,
    );
    expect(err).not.toBeNull();
    expect(err?.message).toContain("CRAWLER_INFO_URL");
    expect(err?.message).not.toContain(secretLike);
    const err2 = await startWorker(NOWHERE, { crawlEnabled: true, env: {} }).then(
      () => null,
      (e: unknown) => e as Error,
    );
    for (const name of ["CRAWLER_NAME", "CRAWLER_INFO_URL", "AUDIT_MAX_PAGES", "AUDIT_MAX_BYTES"])
      expect(err2?.message).toContain(name);
  });
});
