import { describe, expect, it } from "vitest";
import { auditHtml } from "./html-audit.js";
import { auditChunks, extractChunkFacts } from "./chunk-facts.js";

describe("extractChunkFacts", () => {
  it("splits at h2/h3 and reports words, lists and tables per section", () => {
    const html =
      "<body><p>one two three</p><h2>What is it?</h2><p>a b c d</p><ul><li>x</li></ul><h3>مزايا</h3><p>مرحبا بالعالم</p><table><tr><td>1</td></tr></table><h2>End</h2><script>var a=1 2 3</script></body>";
    const f = extractChunkFacts(html);
    expect(f.paragraphs).toBe(3);
    expect(f.sections.map((s) => [s.heading, s.words, s.hasList, s.hasTable])).toEqual([
      [null, 3, false, false],
      ["What is it?", 5, true, false],
      ["مزايا", 3, false, true],
      ["End", 0, false, false],
    ]);
  });
  it("skips an empty lead and handles pages with no headings", () => {
    expect(extractChunkFacts("<body><h2>A</h2><p>x</p></body>").sections[0]?.heading).toBe("A");
    expect(extractChunkFacts("<body></body>").sections).toEqual([]);
  });
});

describe("auditChunks", () => {
  it("flags paragraphs with no h2/h3, and nothing otherwise", () => {
    expect(auditChunks("<body><p>text here</p></body>")).toEqual([
      { code: "chunk_no_subheadings" },
    ]);
    expect(auditChunks("<body><h2>A</h2><p>text</p></body>")).toEqual([]);
    expect(auditChunks("<body><h1>T</h1></body>")).toEqual([]);
  });
  it("is wired into auditHtml", () => {
    const html =
      "<html lang=en><head><title>t</title></head><body><p>hello world</p></body></html>";
    expect(auditHtml(html, "https://a.example.test/").findings.map((f) => f.code)).toContain(
      "chunk_no_subheadings",
    );
  });
});
