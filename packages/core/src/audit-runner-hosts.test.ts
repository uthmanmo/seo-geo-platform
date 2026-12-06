import { describe, expect, it } from "vitest";
import {
  allowedHostRedirect,
  runAudit,
  safeFetchPage,
  type AuditSink,
  type FindingRecord,
  type PageFetcher,
  type PageResponse,
} from "./audit-runner.ts";
import { createSafeFetch } from "./net/index.ts";

// WO-P1-02C acceptance tests. Fake fetchers only, no network.

class Sink implements AuditSink {
  findings: FindingRecord[] = [];
  start(): Promise<void> {
    return Promise.resolve();
  }
  add(f: FindingRecord[]): Promise<void> {
    this.findings.push(...f);
    return Promise.resolve();
  }
  finish(): Promise<void> {
    return Promise.resolve();
  }
  codes(): string[] {
    return this.findings.map((f) => f.code);
  }
}
const page = (links: string[] = []): string =>
  `<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1>${links.map((l) => `<a href="${l}">x</a>`).join("")}</body></html>`;
const ok = (url: string, body: string, contentType = "text/html"): PageResponse => ({
  status: 200,
  contentType,
  body,
  url,
});
const base = { productToken: "TestOnlyPlaceholderBot", maxPages: 20, maxDepth: 3 };

/** Site that lives on www.example.test; the apex only redirects (refused by policy, never followed). */
function wwwSite(extra: Record<string, PageResponse> = {}) {
  const calls: string[] = [];
  const fetchPage: PageFetcher = (url) => {
    calls.push(url);
    const u = new URL(url);
    if (u.hostname === "example.test")
      return Promise.resolve({
        status: 301,
        contentType: "",
        body: "",
        url,
        refusedRedirect: `https://www.example.test${u.pathname}`,
      });
    const hit = extra[url];
    if (hit !== undefined) return Promise.resolve(hit);
    if (u.pathname === "/robots.txt")
      return Promise.resolve(ok(url, "User-agent: *\nAllow: /", "text/plain"));
    if (u.pathname === "/") return Promise.resolve(ok(url, page(["/a"])));
    if (u.pathname === "/a") return Promise.resolve(ok(url, page()));
    return Promise.resolve({ status: 404, contentType: "", body: "", url });
  };
  return { calls, fetchPage };
}

describe("primary host", () => {
  it("apex redirecting to www: the run audits www and reaches real pages", async () => {
    const s = wwwSite();
    const sink = new Sink();
    const out = await runAudit({
      ...base,
      origin: "https://example.test",
      domain: "example.test",
      fetchPage: s.fetchPage,
      sink,
    });
    expect(out.status).toBe("completed");
    expect(out.pages).toBe(2);
    expect(sink.codes()).toContain("canonical_host_redirect");
    expect(s.calls).toContain("https://www.example.test/robots.txt");
    expect(s.calls).not.toContain("https://example.test/robots.txt");
    expect(s.calls).toContain("https://www.example.test/a");
  });
  it("without a domain the old behaviour is kept (apex redirect is another origin)", async () => {
    const s = wwwSite();
    const sink = new Sink();
    await runAudit({ ...base, origin: "https://example.test", fetchPage: s.fetchPage, sink });
    expect(sink.codes()).not.toContain("canonical_host_redirect");
    expect(s.calls.every((c) => new URL(c).hostname === "example.test")).toBe(true);
  });
  it("a look-alike target is never adopted and never requested", async () => {
    const calls: string[] = [];
    const fetchPage: PageFetcher = (url) => {
      calls.push(url);
      return Promise.resolve({
        status: 301,
        contentType: "",
        body: "",
        url,
        refusedRedirect: "https://example.test.evil.test/",
      });
    };
    const sink = new Sink();
    await runAudit({
      ...base,
      origin: "https://example.test",
      domain: "example.test",
      fetchPage,
      sink,
    });
    expect(sink.codes()).not.toContain("canonical_host_redirect");
    expect(calls.every((c) => new URL(c).hostname === "example.test")).toBe(true);
  });
  it("real safeFetchPage with allowedDomain: www hop followed, evil hop sends no request", async () => {
    const seen: string[] = [];
    const sf = createSafeFetch({
      resolver: (h) => {
        seen.push(`dns:${h}`);
        return Promise.resolve([{ address: "93.184.216.34", family: 4 as const }]);
      },
      transport: (req) => {
        seen.push(`req:${req.url.hostname}`);
        const to =
          req.url.hostname === "example.test"
            ? "https://www.example.test/"
            : req.url.hostname === "www.example.test"
              ? ""
              : "";
        return Promise.resolve(
          to === ""
            ? { status: 200, headers: { "content-type": "text/html" }, body: Buffer.from("x") }
            : { status: 301, headers: { location: to }, body: Buffer.from("") },
        );
      },
    });
    const f = safeFetchPage({
      userAgent: "x",
      maxBytes: 1000,
      timeoutMs: 500,
      fetch: sf,
      allowedDomain: "example.test",
    });
    expect((await f("https://example.test/")).url).toBe("https://www.example.test/");
    seen.length = 0;
    const sf2 = createSafeFetch({
      resolver: (h) => {
        seen.push(`dns:${h}`);
        return Promise.resolve([{ address: "93.184.216.34", family: 4 as const }]);
      },
      transport: (req) => {
        seen.push(`req:${req.url.hostname}`);
        return Promise.resolve({
          status: 302,
          headers: { location: "https://example.test.evil.test/" },
          body: Buffer.from(""),
        });
      },
    });
    const g = safeFetchPage({
      userAgent: "x",
      maxBytes: 1000,
      timeoutMs: 500,
      fetch: sf2,
      allowedDomain: "example.test",
    });
    const r = await g("https://example.test/");
    expect(r.refusedRedirect).toBe("https://example.test.evil.test/");
    expect(seen).toEqual(["dns:example.test", "req:example.test"]);
  });
  it("allowedHostRedirect: allowed forms only, https or same origin", () => {
    const r = allowedHostRedirect("example.test");
    expect(r(new URL("https://example.test/"), new URL("https://www.example.test/"))).toBe(true);
    expect(r(new URL("https://example.test/"), new URL("http://www.example.test/"))).toBe(false);
    expect(r(new URL("https://example.test/"), new URL("https://sub.example.test/"))).toBe(false);
  });
});

describe("sitemap discovery", () => {
  const cfg = { maxFiles: 5, maxUrls: 10, maxDepth: 1 };
  const O = "https://www.example.test";
  const run = async (extra: Record<string, PageResponse>, sitemap = cfg) => {
    const s = wwwSite(extra);
    const sink = new Sink();
    const out = await runAudit({ ...base, origin: O, fetchPage: s.fetchPage, sink, sitemap });
    return { s, sink, out };
  };
  const urlset = (locs: string[]): string =>
    `<urlset>${locs.map((l) => `<url><loc>${l}</loc></url>`).join("")}</urlset>`;

  it("crawls same-site sitemap entries, ignores off-site entries and never requests them", async () => {
    const { s, out } = await run({
      [`${O}/sitemap.xml`]: ok(
        `${O}/sitemap.xml`,
        urlset([`${O}/only-in-sitemap`, "https://evil.test/x", "https://example.test/y"]),
        "application/xml",
      ),
      [`${O}/only-in-sitemap`]: ok(`${O}/only-in-sitemap`, page()),
    });
    expect(out.status).toBe("completed");
    expect(s.calls).toContain(`${O}/only-in-sitemap`);
    expect(s.calls.some((c) => c.includes("evil.test"))).toBe(false);
    expect(s.calls.includes("https://example.test/y")).toBe(false);
  });
  it("reads Sitemap lines from robots.txt and ignores other-origin declarations", async () => {
    const { s } = await run({
      [`${O}/robots.txt`]: ok(
        `${O}/robots.txt`,
        `User-agent: *\nAllow: /\nSitemap: ${O}/custom.xml\nSitemap: https://evil.test/s.xml`,
        "text/plain",
      ),
      [`${O}/custom.xml`]: ok(`${O}/custom.xml`, urlset([`${O}/c1`]), "application/xml"),
      [`${O}/c1`]: ok(`${O}/c1`, page()),
    });
    expect(s.calls).toContain(`${O}/custom.xml`);
    expect(s.calls).toContain(`${O}/c1`);
    expect(s.calls.some((c) => c.includes("evil.test"))).toBe(false);
  });
  it("records sitemap_missing for a 404 default and sitemap_unreachable for a broken one", async () => {
    const a = await run({});
    expect(a.sink.codes()).toContain("sitemap_missing");
    const b = await run({
      [`${O}/sitemap.xml`]: { status: 500, contentType: "", body: "", url: `${O}/sitemap.xml` },
    });
    expect(b.sink.codes()).toContain("sitemap_unreachable");
    expect(b.sink.codes()).not.toContain("sitemap_missing");
    const c = await run({ [`${O}/sitemap.xml`]: ok(`${O}/sitemap.xml`, "<html>nope</html>") });
    expect(c.sink.codes()).toContain("sitemap_unreachable");
  });
  it("records sitemap_url_not_crawlable for an entry robots.txt blocks, and does not request it", async () => {
    const { s, sink } = await run({
      [`${O}/robots.txt`]: ok(`${O}/robots.txt`, "User-agent: *\nDisallow: /private", "text/plain"),
      [`${O}/sitemap.xml`]: ok(`${O}/sitemap.xml`, urlset([`${O}/private/x`]), "application/xml"),
    });
    expect(sink.codes()).toContain("sitemap_url_not_crawlable");
    expect(s.calls).not.toContain(`${O}/private/x`);
  });
  it("stops at the file cap, the url cap and the index depth cap", async () => {
    const files: Record<string, PageResponse> = {};
    const idx = (n: number): string => `${O}/i${String(n)}.xml`;
    for (let i = 0; i < 20; i += 1)
      files[idx(i)] = ok(
        idx(i),
        `<sitemapindex><sitemap><loc>${idx(i + 1)}</loc></sitemap></sitemapindex>`,
        "application/xml",
      );
    files[`${O}/sitemap.xml`] = ok(
      `${O}/sitemap.xml`,
      `<sitemapindex><sitemap><loc>${idx(0)}</loc></sitemap></sitemapindex>`,
      "application/xml",
    );
    const a = await run(files);
    expect(a.s.calls.filter((c) => c.endsWith(".xml")).length).toBeLessThanOrEqual(3); // depth 1: index, child, stop
    const many = Array.from({ length: 500 }, (_, i) => `${O}/p${String(i)}`);
    const b = await run(
      { [`${O}/sitemap.xml`]: ok(`${O}/sitemap.xml`, urlset(many), "application/xml") },
      { maxFiles: 2, maxUrls: 7, maxDepth: 1 },
    );
    expect(b.s.calls.filter((c) => /\/p\d+$/.test(c)).length).toBeLessThanOrEqual(7);
  });
  it("is off when the option is absent", async () => {
    const s = wwwSite();
    await runAudit({ ...base, origin: O, fetchPage: s.fetchPage, sink: new Sink() });
    expect(s.calls.some((c) => c.endsWith(".xml"))).toBe(false);
  });
});
