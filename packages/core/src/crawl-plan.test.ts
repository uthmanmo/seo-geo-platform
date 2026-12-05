import { describe, expect, it } from "vitest";
import {
  ALLOW_ALL,
  DISALLOW_ALL,
  Frontier,
  isAllowed,
  normaliseUrl,
  parseRobots,
  policyFromFetch,
} from "./crawl-plan.js";

const ok = (body: string, token = "RasadBot") => parseRobots(body, token);
const can = (p: ReturnType<typeof parseRobots>, path: string) =>
  isAllowed(p, `https://a.com${path}`);

describe("robots.txt (RFC 9309)", () => {
  it("longest match wins and allow wins a tie", () => {
    const p = ok("user-agent: *\ndisallow: /example/page/\nallow: /example/page/disallowed.gif\n");
    expect(can(p, "/example/page/disallowed.gif")).toBe(true);
    expect(can(p, "/example/page/x")).toBe(false);
    const tie = ok("user-agent: *\ndisallow: /a\nallow: /a\n");
    expect(can(tie, "/a")).toBe(true);
  });
  it("uses the product group over *, merges same-token groups, falls back to *", () => {
    const body =
      "user-agent: *\ndisallow: /star\n\nuser-agent: RasadBot\ndisallow: /one\n\nuser-agent: rasadbot\ndisallow: /two\n";
    const p = ok(body);
    expect(can(p, "/one")).toBe(false);
    expect(can(p, "/two")).toBe(false);
    expect(can(p, "/star")).toBe(true);
    expect(can(ok(body, "OtherBot"), "/star")).toBe(false);
    expect(can(ok("user-agent: BazBot\ndisallow: /"), "/x")).toBe(true);
  });
  it("supports * and $, is case sensitive on paths, empty disallow allows all", () => {
    const p = ok("user-agent: *\ndisallow: /*.pdf$\ndisallow: /private*/secret\n");
    expect(can(p, "/a/b.pdf")).toBe(false);
    expect(can(p, "/a/b.pdf?x=1")).toBe(true);
    expect(can(p, "/private-x/secret")).toBe(false);
    expect(can(p, "/PRIVATE/secret")).toBe(true);
    expect(can(ok("user-agent: *\ndisallow:\n"), "/x")).toBe(true);
  });
  it("matches the query string and percent-encoding equivalents", () => {
    const p = ok("user-agent: *\ndisallow: /search?q=\ndisallow: /~me\n");
    expect(can(p, "/search?q=1")).toBe(false);
    expect(can(p, "/%7Eme/x")).toBe(false);
  });
  it("ignores comments, BOM, CRLF and unknown lines", () => {
    const p = ok("\uFEFFuser-agent: * # all\r\nCrawl-delay: 5\r\ndisallow: /x # no\r\n");
    expect(can(p, "/x")).toBe(false);
    expect(can(p, "/y")).toBe(true);
  });
  it("stops reading after 500 KiB", () => {
    const body = "user-agent: *\n" + "#".repeat(500 * 1024) + "\ndisallow: /late\n";
    expect(can(ok(body), "/late")).toBe(true);
  });
  it("maps fetch outcomes: 4xx allow all, 5xx and network error disallow all", () => {
    expect(policyFromFetch({ kind: "status", status: 404 }, "x")).toEqual(ALLOW_ALL);
    expect(policyFromFetch({ kind: "status", status: 403 }, "x")).toEqual(ALLOW_ALL);
    expect(policyFromFetch({ kind: "status", status: 503 }, "x")).toEqual(DISALLOW_ALL);
    expect(policyFromFetch({ kind: "network_error" }, "x")).toEqual(DISALLOW_ALL);
    expect(isAllowed(DISALLOW_ALL, "https://a.com/")).toBe(false);
    expect(isAllowed(ok("user-agent: *\ndisallow: /z"), "not a url")).toBe(false);
  });
});

describe("normaliseUrl", () => {
  it("resolves relative links, drops fragments, refuses other schemes and credentials", () => {
    expect(normaliseUrl("/p#top", "https://a.com/x/")).toBe("https://a.com/p");
    expect(normaliseUrl("javascript:alert(1)", "https://a.com/")).toBeNull();
    expect(normaliseUrl("ftp://a.com/", "https://a.com/")).toBeNull();
    expect(normaliseUrl("https://u:p@a.com/", "https://a.com/")).toBeNull();
    expect(normaliseUrl("http://[bad", "https://a.com/")).toBeNull();
  });
});

describe("Frontier", () => {
  const mk = (over = {}) =>
    new Frontier({
      origin: "https://a.com",
      robots: ok("user-agent: *\ndisallow: /admin"),
      maxPages: 3,
      maxDepth: 2,
      ...over,
    });
  it("stays on one origin, dedupes, honours robots and depth, and says why it skipped", () => {
    const f = mk();
    expect(f.add("/", "https://a.com/", 0)).toBe(true);
    expect(f.add("/#x", "https://a.com/", 1)).toBe(false);
    expect(f.add("https://b.com/", "https://a.com/", 1)).toBe(false);
    expect(f.add("https://sub.a.com/", "https://a.com/", 1)).toBe(false);
    expect(f.add("/admin/x", "https://a.com/", 1)).toBe(false);
    expect(f.add("/deep", "https://a.com/", 3)).toBe(false);
    expect(f.add("mailto:x@a.com", "https://a.com/", 1)).toBe(false);
    expect(f.skipped.map((s) => s.reason)).toEqual([
      "duplicate",
      "other_origin",
      "other_origin",
      "robots",
      "depth",
      "invalid",
    ]);
  });
  it("never queues or issues more than maxPages, breadth first", () => {
    const f = mk();
    for (const p of ["/1", "/2", "/3", "/4"]) f.add(p, "https://a.com/", 1);
    expect(f.skipped.at(-1)).toEqual({ url: "/4", reason: "page_limit" });
    expect([f.next()?.url, f.next()?.url, f.next()?.url, f.next()]).toEqual([
      "https://a.com/1",
      "https://a.com/2",
      "https://a.com/3",
      undefined,
    ]);
  });
  it("a disallow-all robots queues nothing", () => {
    const f = mk({ robots: DISALLOW_ALL });
    expect(f.add("/", "https://a.com/", 0)).toBe(false);
    expect(f.next()).toBeUndefined();
  });
});
