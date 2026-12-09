import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AREAS,
  FINDING_META,
  areaFor,
  buildAuditReport,
  messageKeyFor,
  metaFor,
} from "./audit-report.js";

const rows = [
  { url: "https://a.test/1", code: "title_missing" },
  { url: "https://a.test/2", code: "title_missing" },
  { url: "https://a.test/2", code: "title_missing" }, // duplicate row, same page
  { url: "https://a.test/1", code: "description_missing" },
  { url: "https://a.test/3", code: "noindex" },
  { url: "https://a.test/4", code: "http_status_404" },
  { url: "https://a.test/5", code: "something_new" },
];

describe("buildAuditReport", () => {
  it("counts pages not rows, sorts by severity then pages, and labels as provisional", () => {
    const r = buildAuditReport(rows, { sampleSize: 5 });
    expect(r.totalFindings).toBe(7);
    expect(r.pagesWithFindings).toBe(5);
    expect(r.groups.map((g) => [g.code, g.pages])).toEqual([
      ["title_missing", 2],
      ["noindex", 1],
      ["http_status_404", 1],
      ["description_missing", 1],
      ["something_new", 1],
    ]);
    expect(r.bySeverity).toEqual({ high: 3, medium: 1, low: 1, info: 1 });
    expect(r.severityProvisional).toBe(true);
    expect(r.groups[0]?.messageKey).toBe("audit.finding.title_missing");
    expect(r.groups.map((g) => g.messageKey)).toContain("audit.finding.http_status");
    expect(r.groups.map((g) => g.messageKey)).toContain("audit.finding.unknown");
  });
  it("limits and sorts sample URLs, and a zero or negative sample size gives none", () => {
    const many = Array.from({ length: 10 }, (_, i) => ({
      url: `https://a.test/${String(9 - i)}`,
      code: "h1_missing",
    }));
    expect(buildAuditReport(many, { sampleSize: 3 }).groups[0]?.sampleUrls).toEqual([
      "https://a.test/0",
      "https://a.test/1",
      "https://a.test/2",
    ]);
    expect(buildAuditReport(many, { sampleSize: 0 }).groups[0]?.sampleUrls).toEqual([]);
    expect(buildAuditReport(many, { sampleSize: -4 }).groups[0]?.sampleUrls).toEqual([]);
  });
  it("counts distinct pages with a high-severity finding once, even with several high findings", () => {
    const r = buildAuditReport(
      [
        { url: "https://a.test/1", code: "noindex" },
        { url: "https://a.test/1", code: "title_missing" },
        { url: "https://a.test/2", code: "description_missing" },
      ],
      { sampleSize: 2 },
    );
    expect(r.pagesWithHigh).toBe(1);
    expect(r.pagesWithFindings).toBe(2);
    expect(buildAuditReport([], { sampleSize: 2 }).pagesWithHigh).toBe(0);
  });
  it("an empty input is an empty report, not an error", () => {
    expect(buildAuditReport([], { sampleSize: 3 })).toMatchObject({
      totalFindings: 0,
      pagesWithFindings: 0,
      groups: [],
    });
  });
  it("does not mutate its input", () => {
    const copy = structuredClone(rows);
    buildAuditReport(rows, { sampleSize: 2 });
    expect(rows).toEqual(copy);
  });
});

describe("metaFor", () => {
  it("classes status codes and fetch failures, and falls back safely", () => {
    expect(metaFor("http_status_503").severity).toBe("high");
    expect(metaFor("http_status_404").severity).toBe("medium");
    expect(metaFor("http_status_204").severity).toBe("info");
    expect(metaFor("fetch_timeout")).toEqual({ severity: "medium", category: "crawl" });
    expect(metaFor("unknown")).toEqual({ severity: "info", category: "technical" });
  });
  it("covers every finding code the HTML audit can produce", () => {
    const codes = [
      "title_missing",
      "title_empty",
      "title_multiple",
      "description_missing",
      "description_empty",
      "description_multiple",
      "canonical_missing",
      "canonical_multiple",
      "canonical_invalid",
      "canonical_other_origin",
      "h1_missing",
      "h1_multiple",
      "heading_skip",
      "noindex",
      "html_lang_missing",
      "viewport_missing",
      "hreflang_invalid",
      "hreflang_duplicate",
      "hreflang_no_self",
      "hreflang_no_x_default",
      "jsonld_invalid",
      "jsonld_no_type",
      "jsonld_missing_property",
      "jsonld_faq_not_visible",
      "jsonld_org_no_id",
      "jsonld_org_no_sameas",
      "nojs_no_content",
      "ai_crawler_blocked",
      "aeo_no_question_headings",
      "aeo_question_no_answer",
      "eeat_not_https",
      "eeat_no_author",
      "eeat_no_date",
      "eeat_date_mismatch",
      "eeat_no_about_link",
      "eeat_no_contact_link",
      "eeat_no_policy_link",
      "voice_no_speakable",
      "voice_local_missing_property",
      "chunk_no_subheadings",
      "aeo_definition_not_first",
      "eeat_no_modified_date",
    ];
    for (const c of codes) expect(FINDING_META[c], c).toBeDefined();
  });
});

describe("i18n coverage", () => {
  // Reads the catalog files by relative path (test only): core does not depend on the i18n package.
  // The files are nested objects (next-intl cannot read dotted keys inside a file); flatten to paths.
  const flatten = (value: unknown, path: string, out: Record<string, string | null>): void => {
    if (typeof value === "object" && value !== null) {
      for (const [k, v] of Object.entries(value)) flatten(v, path === "" ? k : `${path}.${k}`, out);
    } else out[path] = value as string | null;
  };
  const load = (locale: string): Record<string, string | null> => {
    const out: Record<string, string | null> = {};
    flatten(
      JSON.parse(
        readFileSync(join(__dirname, "../../i18n/messages", locale, "audit.json"), "utf8"),
      ),
      "",
      out,
    );
    return out;
  };
  it("has a text in English and Arabic for every code, severity and fallback key", () => {
    const keys = [...Object.keys(FINDING_META), "http_status", "fetch_failed", "unknown"].map(
      (c) => `finding.${c}`,
    );
    keys.push("severity.high", "severity.medium", "severity.low", "severity.info");
    for (const a of AREAS) keys.push(`area.${a}`);
    for (const locale of ["en", "ar"]) {
      const m = load(locale);
      for (const k of keys) expect(typeof m[k], `${locale} ${k}`).toBe("string");
      // page.* keys belong to the results screen (Z3.3) and guide.* keys to the per-finding
      // guidance; both are checked by the web audit-results tests.
      expect(
        Object.keys(m)
          .filter((k) => !k.startsWith("page.") && !k.startsWith("guide."))
          .sort(),
      ).toEqual([...keys].sort());
    }
  });
  it("every key a report can name exists in the catalog", () => {
    const m = load("en");
    for (const code of [
      ...Object.keys(FINDING_META),
      "http_status_404",
      "fetch_timeout",
      "weird",
    ]) {
      expect(m[messageKeyFor(code).replace("audit.", "")], code).toBeTypeOf("string");
    }
  });
  it("other locales carry the same keys as null so they fall back", () => {
    expect(Object.keys(load("fr")).sort()).toEqual(Object.keys(load("en")).sort());
    expect(Object.values(load("fr")).every((v) => v === null)).toBe(true);
  });
});

describe("areaFor", () => {
  it("maps every known code to an area, defaulting to seo, and never invents one", () => {
    expect(areaFor("title_missing")).toBe("seo");
    expect(areaFor("http_status_404")).toBe("seo");
    expect(areaFor("ai_crawler_blocked")).toBe("geo");
    expect(areaFor("jsonld_invalid")).toBe("aeo");
    expect(areaFor("voice_no_speakable")).toBe("voice");
    expect(areaFor("eeat_no_author")).toBe("trust");
    for (const c of Object.keys(FINDING_META)) expect(AREAS).toContain(areaFor(c));
  });
  it("puts the area on each report group", () => {
    const r = buildAuditReport(
      [
        { url: "https://a.test/", code: "eeat_no_author" },
        { url: "https://a.test/", code: "title_missing" },
      ],
      { sampleSize: 1 },
    );
    expect(r.groups.map((g) => [g.code, g.area]).sort()).toEqual([
      ["eeat_no_author", "trust"],
      ["title_missing", "seo"],
    ]);
  });
});
