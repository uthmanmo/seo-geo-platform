import { describe, expect, it } from "vitest";
import { auditHtml } from "./html-audit.js";
import { auditEeat } from "./eeat-signals.js";

const codes = (html: string, url = "https://a.example.test/post") =>
  auditEeat(html, url).map((f) => f.code);
const ld = (o: object): string =>
  `<script type="application/ld+json">${JSON.stringify(o)}</script>`;

describe("auditEeat", () => {
  it("flags plain http, not https", () => {
    expect(codes("<p>x</p>", "http://a.example.test/x")).toEqual(["eeat_not_https"]);
    expect(codes("<p>x</p>")).toEqual([]);
  });
  it("does not judge author or date on a page that is not an article", () => {
    expect(codes("<h1>Pricing</h1>")).toEqual([]);
  });
  it("reports an article with no author and no date", () => {
    expect(codes(ld({ "@type": "Article", headline: "h" }))).toEqual([
      "eeat_no_author",
      "eeat_no_modified_date",
      "eeat_no_date",
    ]);
    expect(codes('<meta property="og:type" content="article">')).toEqual([
      "eeat_no_author",
      "eeat_no_modified_date",
      "eeat_no_date",
    ]);
  });
  it("accepts an author from JSON-LD, meta, rel=author or a byline class", () => {
    const base = {
      "@type": "BlogPosting",
      datePublished: "2026-01-02",
      dateModified: "2026-02-01",
    };
    expect(codes(ld({ ...base, author: { "@type": "Person", name: "س" } }))).toEqual([]);
    expect(codes(ld(base) + '<meta name="author" content="A">')).toEqual([]);
    expect(codes(ld(base) + '<a rel="author" href="/a">A</a>')).toEqual([]);
    expect(codes(ld(base) + '<span class="post-byline">A</span>')).toEqual([]);
    expect(codes(ld(base))).toEqual(["eeat_no_author"]);
  });
  it("compares the schema date with the visible date by day", () => {
    const a = {
      "@type": "Article",
      author: "A",
      datePublished: "2026-01-02T10:00:00+03:00",
      dateModified: "2026-02-01",
    };
    expect(codes(ld(a) + '<time datetime="2026-01-02">2 Jan</time>')).toEqual([]);
    expect(
      auditEeat(ld(a) + '<time datetime="2025-12-31">x</time>', "https://a.example.test/p"),
    ).toEqual([{ code: "eeat_date_mismatch", detail: "2026-01-02 vs 2025-12-31" }]);
    expect(
      codes(ld({ ...a, datePublished: undefined }) + '<time datetime="2026-01-02">x</time>'),
    ).toEqual([]);
  });
  it("reports an article with no last-updated date, and accepts meta or JSON-LD", () => {
    const base = { "@type": "Article", author: "A", datePublished: "2026-01-02" };
    expect(codes(ld(base))).toEqual(["eeat_no_modified_date"]);
    expect(codes(ld({ ...base, dateModified: "2026-03-04T00:00:00Z" }))).toEqual([]);
    expect(
      codes(ld(base) + '<meta property="article:modified_time" content="2026-03-04">'),
    ).toEqual([]);
  });
  it("judges About, Contact and policy links on the home page only", () => {
    const home = "https://a.example.test/";
    expect(codes("<p>x</p>", "https://a.example.test/blog")).toEqual([]);
    expect(codes("<p>x</p>", home)).toEqual([
      "eeat_no_about_link",
      "eeat_no_contact_link",
      "eeat_no_policy_link",
    ]);
    const nav =
      '<a href="/about">Who</a><a href="/c">اتصل بنا</a><a href="/legal">سياسة الخصوصية</a>';
    expect(codes(nav, home)).toEqual([]);
  });
  it("is wired into auditHtml and survives bad input", () => {
    const r = auditHtml(
      "<html lang=en><head><title>t</title></head><body></body></html>",
      "http://a.example.test/",
    );
    expect(r.findings.map((f) => f.code)).toContain("eeat_not_https");
    expect(auditEeat("<a href=", "not a url")).toEqual([]);
  });
});
