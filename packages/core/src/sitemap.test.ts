import { describe, expect, it } from "vitest";
import { parseSitemap, sitemapsFromRobots } from "./sitemap.ts";

describe("parseSitemap", () => {
  it("reads a urlset and decodes entities", () => {
    const r = parseSitemap(
      `<?xml version="1.0"?><urlset xmlns="x"><url><loc>https://a.test/?a=1&amp;b=2</loc></url><!-- <loc>https://hidden.test/</loc> --><url><loc><![CDATA[https://a.test/c]]></loc></url></urlset>`,
      10,
    );
    expect(r.kind).toBe("urlset");
    expect(r.locs).toEqual(["https://a.test/?a=1&b=2", "https://a.test/c"]);
  });
  it("reads an index", () => {
    const r = parseSitemap(
      `<sitemapindex><sitemap><loc>https://a.test/s1.xml</loc></sitemap></sitemapindex>`,
      10,
    );
    expect(r).toEqual({ kind: "index", locs: ["https://a.test/s1.xml"], truncated: false });
  });
  it("stops at the cap", () => {
    const body = `<urlset>${Array.from({ length: 50 }, (_, i) => `<url><loc>https://a.test/${String(i)}</loc></url>`).join("")}</urlset>`;
    const r = parseSitemap(body, 5);
    expect(r.locs).toHaveLength(5);
    expect(r.truncated).toBe(true);
  });
  it("treats html, empty input and an external entity as unknown or inert", () => {
    expect(parseSitemap("<html><body>no</body></html>", 5).kind).toBe("unknown");
    expect(parseSitemap("", 5).locs).toEqual([]);
    const xxe = `<?xml version="1.0"?><!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><urlset><url><loc>&e;</loc></url></urlset>`;
    expect(parseSitemap(xxe, 5).locs).toEqual(["&e;"]); // never expanded
  });
  it("is linear on a hostile input", () => {
    const t = Date.now();
    parseSitemap(`<urlset>${"<loc>".repeat(50_000)}`, 100);
    parseSitemap(`<urlset>${"<!--".repeat(50_000)}`, 100);
    parseSitemap(`<urlset>${"<![CDATA[".repeat(50_000)}`, 100);
    parseSitemap(`<urlset>${"<loc >".repeat(50_000)}`, 100);
    expect(Date.now() - t).toBeLessThan(1000);
  });
});

describe("sitemapsFromRobots", () => {
  it("reads absolute Sitemap lines only, once each", () => {
    const robots =
      "User-agent: *\nSitemap: https://a.test/s.xml\nsitemap:https://a.test/s.xml\nSitemap: /rel.xml\nSitemap: ftp://x/s";
    expect(sitemapsFromRobots(robots, 10)).toEqual(["https://a.test/s.xml"]);
  });
});
