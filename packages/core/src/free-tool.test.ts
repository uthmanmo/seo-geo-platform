/* eslint-disable @typescript-eslint/require-await -- test doubles return promises without awaiting */
import { describe, expect, it } from "vitest";
import { FetchFailure, type PageFetcher } from "./audit-runner.ts";
import { checkAiReadiness, FreeToolError, normalizeToolUrl } from "./free-tool.ts";

const page = (body: string, extra: Record<string, unknown> = {}) => ({
  status: 200,
  contentType: "text/html",
  body,
  url: "https://example.test/",
  ...extra,
});

describe("normalizeToolUrl", () => {
  it("adds https and drops the fragment", () => {
    expect(normalizeToolUrl("example.test/a#x")).toBe("https://example.test/a");
  });
  it.each([
    "http://localhost/",
    "http://127.0.0.1/",
    "https://10.0.0.5/",
    "http://169.254.169.254/latest",
    "https://[::1]/",
    "http://intranet/",
    "https://user:pw@example.test/",
    "https://example.test:8443/",
    "ftp://example.test/",
    "file:///etc/passwd",
    "http://metadata.google.internal/",
    "x",
  ])("refuses %s", (u) => {
    expect(normalizeToolUrl(u)).toBeNull();
  });
});

describe("checkAiReadiness", () => {
  it("refuses a private address before any fetch", async () => {
    let called = false;
    const f: PageFetcher = async () => {
      called = true;
      return page("");
    };
    await expect(checkAiReadiness("http://127.0.0.1/", f)).rejects.toMatchObject({
      code: "invalid_url",
    });
    expect(called).toBe(false);
  });

  it("maps fetch failures and refused redirects to unreachable", async () => {
    const boom: PageFetcher = async () => {
      throw new FetchFailure("blocked_address");
    };
    await expect(checkAiReadiness("https://example.test/", boom)).rejects.toMatchObject({
      code: "unreachable",
    });
    const redirected: PageFetcher = async () => page("", { refusedRedirect: "https://evil.test/" });
    await expect(checkAiReadiness("https://example.test/", redirected)).rejects.toBeInstanceOf(
      FreeToolError,
    );
  });

  it("rejects non-HTML", async () => {
    const f: PageFetcher = async () => page("{}", { contentType: "application/json" });
    await expect(checkAiReadiness("https://example.test/", f)).rejects.toMatchObject({
      code: "not_html",
    });
  });

  it("scores a bare page with the audit's own codes and reports blocked AI crawlers", async () => {
    const f: PageFetcher = async (u) =>
      u.endsWith("/robots.txt")
        ? page("User-agent: GPTBot\nDisallow: /\n", { contentType: "text/plain" })
        : page("<html><body><p>hello</p></body></html>");
    const r = await checkAiReadiness(
      "https://example.test/",
      f,
      () => new Date("2026-12-10T00:00:00Z"),
    );
    const codes = r.findings.map((x) => x.code);
    expect(codes).toContain("title_missing");
    expect(codes).toContain("ai_crawler_blocked");
    expect(r.blockedAiCrawlers).toEqual(["GPTBot"]);
    expect(r.score).toBeLessThan(100);
    expect(r.score).toBeGreaterThanOrEqual(0);
    expect(r.fetchedAt).toBe("2026-12-10T00:00:00.000Z");
  });

  it("treats a failing robots.txt as no blocks", async () => {
    const f: PageFetcher = async (u) => {
      if (u.endsWith("/robots.txt")) throw new FetchFailure("timeout");
      return page("<html><head><title>T</title></head><body></body></html>");
    };
    const r = await checkAiReadiness("https://example.test/", f);
    expect(r.blockedAiCrawlers).toEqual([]);
  });
});
