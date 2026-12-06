import { describe, expect, it } from "vitest";
import {
  buildUserAgent,
  CRAWLER_DEFAULTS,
  CrawlerConfigError,
  looksLikePlaceholder,
  readCrawlerConfig,
} from "./crawler-config.ts";

const good = {
  CRAWLER_NAME: "SomeBot",
  CRAWLER_INFO_URL: "https://crawler.example-owner.io/about",
  AUDIT_MAX_PAGES: "50",
  AUDIT_MAX_DEPTH: "3",
  AUDIT_FETCH_TIMEOUT_MS: "10000",
  AUDIT_MAX_BYTES: "1000000",
};

const issues = (fn: () => unknown): string[] => {
  try {
    fn();
  } catch (e) {
    if (e instanceof CrawlerConfigError) return e.issues.map((i) => i.path);
    throw e;
  }
  return [];
};

describe("readCrawlerConfig", () => {
  it("crawling off: nothing is required and nothing is returned", () => {
    expect(readCrawlerConfig({}, false)).toBeNull();
    expect(readCrawlerConfig(good, false)).toBeNull();
  });

  it("crawling on with valid settings: the user agent has the agreed shape", () => {
    const c = readCrawlerConfig(good, true);
    expect(c?.userAgent).toBe("SomeBot/1.0 (+https://crawler.example-owner.io/about)");
    expect(c?.productToken).toBe("SomeBot");
    expect(c?.maxPages).toBe(50);
    expect(readCrawlerConfig({ ...good, CRAWLER_VERSION: "2.1" }, true)?.userAgent).toBe(
      "SomeBot/2.1 (+https://crawler.example-owner.io/about)",
    );
  });

  it("uses the owner-approved pacing defaults, and lets config override them", () => {
    const c = readCrawlerConfig(good, true);
    expect(c?.minDelayMs).toBe(CRAWLER_DEFAULTS.minDelayMs);
    expect(c?.minDelayMs).toBe(1000);
    expect(c?.maxRunMs).toBe(900_000);
    const o = readCrawlerConfig(
      { ...good, AUDIT_MIN_DELAY_MS: "2500", AUDIT_MAX_RUN_MS: "60000" },
      true,
    );
    expect(o?.minDelayMs).toBe(2500);
    expect(o?.maxRunMs).toBe(60_000);
  });

  it("crawling on with nothing set: names every missing variable, and the name and URL have no default", () => {
    const names = issues(() => readCrawlerConfig({}, true));
    expect(names).toEqual([
      "CRAWLER_NAME",
      "CRAWLER_INFO_URL",
      "AUDIT_MAX_PAGES",
      "AUDIT_MAX_DEPTH",
      "AUDIT_FETCH_TIMEOUT_MS",
      "AUDIT_MAX_BYTES",
    ]);
    // Empty strings count as missing.
    expect(issues(() => readCrawlerConfig({ ...good, CRAWLER_NAME: "  " }, true))).toEqual([
      "CRAWLER_NAME",
    ]);
  });

  it("refuses placeholders and unsafe values, even when crawling is off", () => {
    for (const bad of [
      { CRAWLER_NAME: "unset" },
      { CRAWLER_NAME: "PlaceholderBot" },
      { CRAWLER_NAME: "ab" },
      { CRAWLER_NAME: "Bot Name" },
      { CRAWLER_INFO_URL: "http://crawler.example-owner.io/" },
      { CRAWLER_INFO_URL: "https://example.com/bot" },
      { CRAWLER_INFO_URL: "https://localhost/bot" },
      { CRAWLER_INFO_URL: "https://user:pw@crawler.example-owner.io/" },
      { CRAWLER_INFO_URL: "not a url" },
      { AUDIT_MAX_PAGES: "0" },
      { AUDIT_MAX_PAGES: "100000" },
      { AUDIT_MAX_DEPTH: "99" },
      { AUDIT_MIN_DELAY_MS: "-1" },
      { AUDIT_MAX_RUN_MS: "5" },
      { CRAWLER_VERSION: "latest" },
    ]) {
      const key = Object.keys(bad)[0] ?? "";
      expect(
        issues(() => readCrawlerConfig({ ...good, ...bad }, false)),
        key,
      ).toEqual([key]);
      expect(
        issues(() => readCrawlerConfig({ ...good, ...bad }, true)),
        key,
      ).toEqual([key]);
    }
  });

  it("never puts a value in the error text", () => {
    const secret = "TOPSECRETVALUE-9f3";
    try {
      readCrawlerConfig(
        { ...good, CRAWLER_INFO_URL: `http://${secret}.io/`, AUDIT_MAX_PAGES: secret },
        true,
      );
      throw new Error("must not pass");
    } catch (e) {
      expect(e).toBeInstanceOf(CrawlerConfigError);
      expect((e as Error).message).not.toContain(secret);
      expect((e as Error).message).toContain("CRAWLER_INFO_URL");
      expect((e as Error).message).toContain("AUDIT_MAX_PAGES");
    }
  });

  it("no accepted configuration yields a user agent with a placeholder", () => {
    const c = readCrawlerConfig(good, true);
    expect(looksLikePlaceholder(c?.userAgent ?? "unset")).toBe(false);
    expect(buildUserAgent("SomeBot", "1.0", "https://crawler.example-owner.io/")).toMatch(
      /^SomeBot\/1\.0 \(\+https:\/\//,
    );
  });
  it("sets the approved politeness defaults", () => {
    const c = readCrawlerConfig(good, true);
    expect(c?.politeness).toEqual({
      crawlDelayCapMs: 30_000,
      serverErrorBackoffMs: [1000, 4000],
      halveOnRateLimit: true,
    });
  });
});
