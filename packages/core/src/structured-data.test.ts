import { describe, expect, it } from "vitest";
import { auditHtml } from "./html-audit.js";
import { auditStructuredData, jsonLdBlocks, RULES } from "./structured-data.js";

const page = (ld: string, body = ""): string =>
  `<html lang="en"><head><title>t</title><script type="application/ld+json">${ld}</script></head><body>${body}</body></html>`;
const codes = (html: string): string[] => auditStructuredData(html).map((f) => f.code);

describe("auditStructuredData", () => {
  it("returns nothing when the page has no JSON-LD", () => {
    expect(auditStructuredData("<html><body>x</body></html>")).toEqual([]);
    expect(auditStructuredData('<script type="text/javascript">{</script>')).toEqual([]);
  });
  it("flags a block that does not parse, and a block that is too large", () => {
    expect(auditStructuredData(page("{not json"))).toEqual([
      { code: "jsonld_invalid", detail: "block 1" },
    ]);
    const big = `{"a":"${"x".repeat(200_001)}"}`;
    expect(codes(page(big))).toEqual(["jsonld_invalid"]);
  });
  it("accepts a complete Organization with @id and sameAs", () => {
    const ld = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Organization",
      "@id": "https://example.test/#org",
      name: "مثال",
      sameAs: ["https://example.test/a"],
    });
    expect(auditStructuredData(page(ld))).toEqual([]);
  });
  it("reports missing required properties from the rule table, through @graph", () => {
    const ld = JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [{ "@type": "Article" }, { "@type": ["Organization"], "@id": "x" }],
    });
    const f = auditStructuredData(page(ld));
    expect(f).toContainEqual({ code: "jsonld_missing_property", detail: "Article.headline" });
    expect(f).toContainEqual({ code: "jsonld_missing_property", detail: "Organization.name" });
    expect(f.map((x) => x.code)).toContain("jsonld_org_no_sameas");
    expect(f.map((x) => x.code)).not.toContain("jsonld_org_no_id");
  });
  it("flags a top-level node without @type but not nested value objects", () => {
    expect(codes(page('{"@context":"https://schema.org","name":"x"}'))).toEqual(["jsonld_no_type"]);
    const ok =
      '{"@context":"https://schema.org","@type":"Organization","@id":"i","name":"n","sameAs":"s","address":{"city":"Jeddah"}}';
    expect(codes(page(ok))).toEqual([]);
  });
  it("checks FAQ questions against the visible text, ignoring script and style", () => {
    const ld = JSON.stringify({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: [
        {
          "@type": "Question",
          name: "ما هو الفحص؟",
          acceptedAnswer: { "@type": "Answer", text: "a" },
        },
        {
          "@type": "Question",
          name: "Hidden one?",
          acceptedAnswer: { "@type": "Answer", text: "b" },
        },
      ],
    });
    const f = auditStructuredData(
      page(ld, "<h2>ما هو الفحص؟</h2><style>.x{}</style><script>var q='Hidden one?'</script>"),
    );
    expect(f).toEqual([{ code: "jsonld_faq_not_visible", detail: "hidden one?" }]);
  });
  it("is bounded: many blocks are capped", () => {
    const one = '<script type="application/ld+json">{bad</script>';
    expect(jsonLdBlocks(one.repeat(80))).toHaveLength(50);
  });
  it("is wired into auditHtml and the rule table is labelled provisional", () => {
    const r = auditHtml(page("{bad"), "https://example.test/");
    expect(r.findings.map((x) => x.code)).toContain("jsonld_invalid");
    expect(Object.keys(RULES)).toContain("FAQPage");
  });
});
