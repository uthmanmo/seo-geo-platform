import { afterEach, describe, expect, it } from "vitest";
import { appOrigin } from "./site-origin";
import robots from "../app/robots";
import sitemap from "../app/sitemap";

const saved = process.env.APP_URL;
afterEach(() => {
  if (saved === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = saved;
});

describe("origin, robots, sitemap", () => {
  it("strips path and slash from APP_URL", () => {
    process.env.APP_URL = "https://example.test/some/path/";
    expect(appOrigin()).toBe("https://example.test");
  });
  it("robots keeps private areas out and points at the sitemap", () => {
    process.env.APP_URL = "https://example.test";
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rule?.disallow).toEqual(expect.arrayContaining(["/api/", "/en/w/", "/ar/admin"]));
    expect(r.sitemap).toBe("https://example.test/sitemap.xml");
  });
  it("sitemap lists only public pages in both languages", () => {
    process.env.APP_URL = "https://example.test";
    const urls = sitemap().map((s) => s.url);
    expect(urls).toEqual([
      "https://example.test/ar",
      "https://example.test/en",
      "https://example.test/ar/free-trial",
      "https://example.test/en/free-trial",
      "https://example.test/ar/mcp",
      "https://example.test/en/mcp",
      "https://example.test/ar/free-audit",
      "https://example.test/en/free-audit",
    ]);
    expect(urls.some((u) => /\/w\/|admin|api/.test(u))).toBe(false);
  });
});
