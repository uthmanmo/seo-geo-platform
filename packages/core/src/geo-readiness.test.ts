import { describe, expect, it } from "vitest";
import { auditHtml } from "./html-audit.js";
import {
  AI_CRAWLERS,
  aiCrawlerAccess,
  blockedAiCrawlers,
  noContentWithoutJs,
  visibleWordCount,
} from "./geo-readiness.js";

const HOME = "https://a.example.test/";

describe("AI crawler access", () => {
  it("reports nothing for an empty or star-only robots.txt", () => {
    expect(blockedAiCrawlers("", HOME)).toEqual([]);
    expect(blockedAiCrawlers("User-agent: *\nDisallow: /private\n", HOME)).toEqual([]);
    // A star block is the normal crawl check's job, not repeated per AI token.
    expect(blockedAiCrawlers("User-agent: *\nDisallow: /\n", HOME)).toEqual([]);
  });
  it("lists named crawlers blocked from the home page, case-insensitively", () => {
    const body = "user-agent: gptbot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /docs\n";
    expect(blockedAiCrawlers(body, HOME)).toEqual(["GPTBot"]);
  });
  it("a named group with an allow overrides, and grouped agents share rules", () => {
    const body = "User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\nAllow: /$\n";
    expect(blockedAiCrawlers(body, HOME)).toEqual([]);
    const both = "User-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n";
    expect(blockedAiCrawlers(both, HOME)).toEqual(["GPTBot", "CCBot"]);
  });
  it("returns one row per token with the named flag", () => {
    const rows = aiCrawlerAccess("User-agent: CCBot\nDisallow: /\n", HOME);
    expect(rows).toHaveLength(AI_CRAWLERS.length);
    expect(rows.find((r) => r.token === "CCBot")).toEqual({
      token: "CCBot",
      named: true,
      homeAllowed: false,
    });
    expect(rows.find((r) => r.token === "GPTBot")?.named).toBe(false);
  });
});

describe("no-JavaScript readability", () => {
  it("counts words in Arabic and Latin text and ignores scripts, styles and noscript", () => {
    const html =
      "<html><head><title>x y</title></head><body><script>var a = 1 2 3</script><style>.a{}</style><noscript>enable js</noscript><p>مرحبا بالعالم hello</p></body></html>";
    expect(visibleWordCount(html)).toBe(3);
  });
  it("flags an empty app shell that loads a script, not an empty page without scripts", () => {
    expect(
      noContentWithoutJs(
        '<html><body><div id="root"></div><script src="/a.js"></script></body></html>',
      ),
    ).toBe(true);
    expect(noContentWithoutJs("<html><body></body></html>")).toBe(false);
    expect(
      noContentWithoutJs("<html><body><p>hi</p><script src=a.js></script></body></html>"),
    ).toBe(false);
  });
  it("is wired into auditHtml", () => {
    const html =
      '<html lang="en"><head><title>t</title></head><body><div id="root"></div><script src="/a.js"></script></body></html>';
    expect(auditHtml(html, HOME).findings.map((f) => f.code)).toContain("nojs_no_content");
  });
});
