import { describe, expect, it } from "vitest";
import { auditHtml } from "./html-audit.js";
import { auditAeo, extractAeoFacts, isQuestionText } from "./aeo-onpage.js";

describe("isQuestionText", () => {
  it("recognises English and Arabic questions", () => {
    for (const t of [
      "What is a sitemap",
      "how to fix it",
      "Is it free?",
      "ما هو الفحص",
      "كيف أبدأ",
      "هل يعمل؟",
      "السعر كم؟",
    ])
      expect(isQuestionText(t), t).toBe(true);
  });
  it("rejects statements and empty text", () => {
    for (const t of ["Pricing", "Our services", "", "   ", "مزايا المنتج", "Whatever you like"])
      expect(isQuestionText(t), t).toBe(false);
  });
});

describe("extractAeoFacts", () => {
  it("reads the answer kind and the first paragraph word count", () => {
    const html =
      "<h1>T</h1><h2>What is it?</h2><p>It is a tool for checking pages.</p><h3>هل يعمل؟</h3><ul><li>نعم</li></ul><h2>How much?</h2><table><tr><td>1</td></tr></table><h2>Why now?</h2><h2>About us</h2><p>x</p>";
    const f = extractAeoFacts(html);
    expect(f.headings).toBe(5);
    expect(f.questionHeadings.map((q) => [q.text, q.answer, q.answerWords])).toEqual([
      ["What is it?", "paragraph", 7],
      ["هل يعمل؟", "list", null],
      ["How much?", "table", null],
      ["Why now?", "none", null],
    ]);
  });
  it("skips empty paragraphs, stops at the next heading, ignores h1 and scripts", () => {
    const html =
      "<h2>Why?</h2><p> </p><p>Because.</p><h2>When?</h2><script>var x=1</script><h3>Next</h3><p>late</p>";
    const f = extractAeoFacts(html);
    expect(f.questionHeadings[0]).toMatchObject({ answer: "paragraph", answerWords: 1 });
    expect(f.questionHeadings[1]).toMatchObject({ answer: "none" });
  });
});

describe("definition first", () => {
  const codesOf = (h: string): string[] => auditAeo(h).map((f) => f.code);
  it("accepts a definition in the first sentence, English and Arabic", () => {
    expect(
      codesOf("<h2>What is SEO?</h2><p>SEO is the practice of improving visibility. More.</p>"),
    ).toEqual([]);
    expect(codesOf("<h2>ما هو الفحص؟</h2><p>الفحص هو مراجعة الصفحات. وتفاصيل أخرى.</p>")).toEqual(
      [],
    );
  });
  it("flags a what-is question whose first sentence does not define", () => {
    expect(codesOf("<h2>What is SEO?</h2><p>Great question. SEO is a thing.</p>")).toEqual([
      "aeo_definition_not_first",
    ]);
    expect(codesOf("<h2>ما هو الفحص؟</h2><p>سؤال جيد. الفحص مهم.</p>")).toEqual([
      "aeo_definition_not_first",
    ]);
  });
  it("ignores other questions and list answers", () => {
    expect(codesOf("<h2>How do I start?</h2><p>Open the page.</p>")).toEqual([]);
    expect(codesOf("<h2>What is SEO?</h2><ul><li>a</li></ul>")).toEqual([]);
  });
});

describe("auditAeo", () => {
  it("reports no question headings only when there are headings", () => {
    expect(auditAeo("<p>text</p>")).toEqual([]);
    expect(auditAeo("<h2>Pricing</h2><p>x</p>")).toEqual([{ code: "aeo_no_question_headings" }]);
  });
  it("reports a question heading without an answer, and is wired into auditHtml", () => {
    expect(auditAeo("<h2>What is X?</h2><h2>Y</h2>")).toEqual([
      { code: "aeo_question_no_answer", detail: "What is X?" },
    ]);
    const r = auditHtml(
      "<html lang=en><head><title>t</title></head><body><h2>Pricing</h2><p>x</p></body></html>",
      "https://a.example.test/",
    );
    expect(r.findings.map((f) => f.code)).toContain("aeo_no_question_headings");
  });
});
