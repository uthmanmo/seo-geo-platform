import { describe, expect, it } from "vitest";
import { buildCitationRecommendations, normalizeSourceUrl } from "./citation-gaps.js";

const base = { siteHost: "example.com", findings: [], relevantAreas: ["geo", "aeo"] as const };

describe("normalizeSourceUrl", () => {
  it("drops tracking params, fragment, www and trailing slash", () => {
    expect(normalizeSourceUrl("https://WWW.Foo.com/a/?utm_source=x&b=2&a=1#top")?.url).toBe(
      "foo.com/a?a=1&b=2",
    );
  });
  it("rejects non-http urls and garbage", () => {
    expect(normalizeSourceUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeSourceUrl("not a url")).toBeNull();
  });
});

describe("buildCitationRecommendations", () => {
  it("says no data when there are no observations (nothing invented)", () => {
    const r = buildCitationRecommendations({ ...base, observations: [] });
    expect(r).toEqual({
      dataState: "no_citation_data",
      prompts: [],
      pagesToFix: [],
      unmappedGapPrompts: [],
    });
  });

  it("marks a prompt as no_sources when the engine returns none, never a gap", () => {
    const r = buildCitationRecommendations({
      ...base,
      observations: [{ promptId: "p1", engine: "e1", engineReturnsSources: false, sources: [] }],
    });
    expect(r.prompts[0]?.state).toBe("no_sources");
    expect(r.prompts[0]?.beatingSources).toEqual([]);
    expect(r.dataState).toBe("partial");
  });

  it("treats the site and its subdomains as the site (not a gap), lists nothing as beating then", () => {
    const r = buildCitationRecommendations({
      ...base,
      observations: [
        {
          promptId: "gap",
          engine: "e1",
          engineReturnsSources: true,
          sources: [
            { url: "https://a.org/x?utm_medium=y", kind: "cited" },
            { url: "https://blog.example.com/z", kind: "listed" },
          ],
        },
        {
          promptId: "gap",
          engine: "e2",
          engineReturnsSources: true,
          sources: [{ url: "https://www.a.org/x", kind: "cited" }],
        },
        {
          promptId: "won",
          engine: "e1",
          engineReturnsSources: true,
          sources: [
            { url: "https://example.com/p", kind: "cited" },
            { url: "https://a.org/x", kind: "cited" },
          ],
        },
      ],
    });
    const gap = r.prompts.find((p) => p.promptId === "gap");
    // blog.example.com is the site's own subdomain: counts as the site cited, so not a gap.
    expect(gap?.state).toBe("site_cited");
    const won = r.prompts.find((p) => p.promptId === "won");
    expect(won?.state).toBe("site_cited");
    expect(won?.beatingSources).toEqual([]);
  });

  it("gap prompt: ranks beating sources by engine count and links only mapped pages", () => {
    const r = buildCitationRecommendations({
      siteHost: "example.com",
      relevantAreas: ["geo", "aeo"],
      findings: [
        { url: "https://example.com/guide", code: "aeo_no_question_headings" },
        { url: "https://example.com/guide", code: "title_missing" },
        { url: "https://example.com/other", code: "ai_crawler_blocked" },
      ],
      observations: [
        {
          promptId: "g",
          engine: "e1",
          engineReturnsSources: true,
          targetUrl: "https://example.com/guide/",
          sources: [
            { url: "https://a.org/x", kind: "cited" },
            { url: "https://b.org/y", kind: "cited" },
          ],
        },
        {
          promptId: "g",
          engine: "e2",
          engineReturnsSources: true,
          sources: [{ url: "https://a.org/x", kind: "listed" }],
        },
        {
          promptId: "h",
          engine: "e1",
          engineReturnsSources: true,
          sources: [{ url: "https://c.org", kind: "cited" }],
        },
      ],
    });
    const g = r.prompts.find((p) => p.promptId === "g");
    expect(g?.state).toBe("gap");
    expect(g?.beatingSources.map((s) => [s.url, s.engines])).toEqual([
      ["a.org/x", ["e1", "e2"]],
      ["b.org/y", ["e1"]],
    ]);
    // Only the mapped page, only relevant areas (title_missing is seo: left out).
    expect(r.pagesToFix).toHaveLength(1);
    expect(r.pagesToFix[0]?.url).toBe("example.com/guide");
    expect(r.pagesToFix[0]?.findings.map((f) => f.code)).toEqual(["aeo_no_question_headings"]);
    // Prompt h has a gap but no mapped page: reported as unmapped, no page is guessed.
    expect(r.unmappedGapPrompts).toEqual(["h"]);
  });

  it("does not turn outside URLs into recommendations for the audited site", () => {
    const scopes = [
      ["competitor", "https://competitor.test/guide"],
      ["suffix-lookalike", "https://example.com.competitor.test/guide"],
      ["first-party", "https://help.example.com/guide"],
    ] as const;
    const result = buildCitationRecommendations({
      ...base,
      observations: scopes.map(([promptId, targetUrl]) => ({
        promptId,
        targetUrl,
        engine: "fixture-engine",
        engineReturnsSources: true,
        sources: [{ url: "https://cited-source.test/article", kind: "cited" }],
      })),
      findings: scopes.map(([, url]) => ({ url, code: "aeo_no_question_headings" })),
    });
    expect(result.pagesToFix).toEqual([
      {
        url: "help.example.com/guide",
        link: "mapped_to_prompt",
        promptIds: ["first-party"],
        findings: [expect.objectContaining({ code: "aeo_no_question_headings" })],
      },
    ]);
    expect(result.unmappedGapPrompts).toEqual(["competitor", "suffix-lookalike"]);
    expect(result.prompts.every((prompt) => prompt.state === "gap")).toBe(true);
  });
});
