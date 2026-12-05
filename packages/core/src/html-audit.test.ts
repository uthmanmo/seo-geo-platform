import { describe, expect, it } from "vitest";
import { HtmlLimitError, auditHtml, extractFacts, scan } from "./html-audit.js";

const URL1 = "https://a.com/page";
const codes = (html: string) => auditHtml(html, URL1).findings.map((f) => f.code);
const good = `<!doctype html><html lang="ar" dir="rtl"><head><title> مرحبا &amp; أهلا </title>
<meta name="description" content="وصف"><meta name="viewport" content="width=device-width">
<link rel="canonical" href="/page"><link rel="alternate" hreflang="ar" href="https://a.com/page">
<link rel="alternate" hreflang="x-default" href="https://a.com/page"></head><body><h1>عنوان</h1><h2>ما هو x؟</h2><p>x هو جواب</p></body></html>`;

describe("auditHtml", () => {
  it("a complete page has no findings and facts are decoded", () => {
    const r = auditHtml(good, URL1);
    expect(r.findings).toEqual([]);
    expect(r.facts.titles).toEqual(["مرحبا & أهلا"]);
    expect(r.facts.htmlLang).toBe("ar");
  });
  it("reports missing and empty basics", () => {
    expect(codes("<html><head></head><body></body></html>")).toEqual([
      "title_missing",
      "description_missing",
      "canonical_missing",
      "h1_missing",
      "html_lang_missing",
      "viewport_missing",
    ]);
    expect(
      codes(
        '<html lang="en"><head><title> </title><meta name="description" content=""></head></html>',
      ),
    ).toEqual(expect.arrayContaining(["title_empty", "description_empty"]));
  });
  it("reports duplicates, heading skips and noindex", () => {
    const c = codes(
      '<html lang="en"><head><title>a</title><title>b</title><meta name="robots" content="NoIndex, follow"><meta name="viewport" content="x"></head><body><h1>a</h1><h1>b</h1><h4>c</h4></body></html>',
    );
    expect(c).toEqual(
      expect.arrayContaining(["title_multiple", "h1_multiple", "heading_skip", "noindex"]),
    );
  });
  it("checks canonical: invalid, other origin, multiple", () => {
    const h = (c: string) =>
      `<html lang="en"><head><title>t</title>${c}</head><body><h1>x</h1></body></html>`;
    expect(codes(h('<link rel="canonical" href="javascript:x">'))).toContain("canonical_invalid");
    expect(codes(h('<link rel="canonical" href="">'))).toContain("canonical_invalid");
    expect(codes(h('<link rel="canonical" href="https://b.com/p">'))).toContain(
      "canonical_other_origin",
    );
    expect(codes(h('<link rel="canonical" href="/a"><link rel="canonical" href="/b">'))).toContain(
      "canonical_multiple",
    );
  });
  it("checks hreflang shape, duplicates, self link and x-default", () => {
    const h = (l: string) => `<html lang="en"><head><title>t</title>${l}</head></html>`;
    const c = codes(
      h(
        '<link rel="alternate" hreflang="english" href="/e"><link rel="alternate" hreflang="en-US" href="/e"><link rel="alternate" hreflang="EN-us" href="/e2">',
      ),
    );
    expect(c).toEqual(
      expect.arrayContaining([
        "hreflang_invalid",
        "hreflang_duplicate",
        "hreflang_no_self",
        "hreflang_no_x_default",
      ]),
    );
  });
  it("ignores tags inside comments, scripts, styles and templates", () => {
    const f = extractFacts(
      '<head><!-- <title>no</title> --><script>var a="<title>x</title><h1>y</h1>";</script><style>h1{}</style><template><h1>t</h1></template><title>yes</title></head><body><h1>real</h1></body>',
    );
    expect(f.titles).toEqual(["yes"]);
    expect(f.h1).toEqual(["real"]);
  });
  it("a title in the body (e.g. svg) is not the page title", () => {
    expect(extractFacts("<head></head><body><svg><title>icon</title></svg></body>").titles).toEqual(
      [],
    );
  });
  it("handles broken markup without throwing or hanging", () => {
    expect(() => auditHtml('<<<>>><a href="x<title>unclosed<h1', URL1)).not.toThrow();
    expect(() => auditHtml("<!-- never closed <title>x", URL1)).not.toThrow();
    expect(() => auditHtml("<script>never closed <title>x</title>", URL1)).not.toThrow();
  });
  it("attribute values keep their first occurrence and entities", () => {
    const f = extractFacts('<meta name="description" content="a &amp; b" content="second">');
    expect(f.metaDescriptions).toEqual(["a & b"]);
  });
});

describe("limits", () => {
  it("refuses oversize input and tag floods", () => {
    expect(() => scan("x".repeat(2_000_001))).toThrow(HtmlLimitError);
    expect(() => scan("<b>".repeat(50_001))).toThrow(HtmlLimitError);
  });
  it("is linear on a hostile quote-heavy input", () => {
    const t = Date.now();
    scan("<a " + 'b="'.repeat(20000) + ">");
    scan("<".repeat(100000));
    expect(Date.now() - t).toBeLessThan(2000);
  });
});
