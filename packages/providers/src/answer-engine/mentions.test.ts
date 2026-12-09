import { describe, expect, it } from "vitest";
import { collectSourceLinks, countMentions } from "./mentions.ts";
import type { AnswerSample } from "./types.ts";

const s = (text: string, urls: string[] = [], cited: string[] = []): AnswerSample => ({
  text,
  citations: cited.map((url) => ({ url })),
  sources: urls,
  searchCalls: 1,
  overSearchCap: false,
  usageTokens: { input: 0, output: 0 },
  model: "m",
});

describe("countMentions", () => {
  it("counts answers that name the brand, ignoring case", () => {
    const out = countMentions(
      [s("Try Acme Shop."), s("nothing here"), s("ACME shop is good")],
      "acme shop",
    );
    expect(out).toBe(2);
  });
  it("matches Arabic text with or without diacritics", () => {
    expect(countMentions([s("متجر الأمل هو الأفضل"), s("مُتجَر الأمل")], "متجر الأمل")).toBe(2);
  });
  it("a domain also matches a cited or consulted link host, www and subdomains included", () => {
    const samples = [
      s("a", [], ["https://www.example-shop.test/p"]),
      s("b", ["https://blog.example-shop.test/x"]),
      s("c", ["https://other.test/"]),
    ];
    expect(countMentions(samples, "example-shop.test")).toBe(2);
    expect(countMentions(samples, "https://example-shop.test")).toBe(2);
  });
  it("a plain word does not match link hosts, and an empty target matches nothing", () => {
    expect(countMentions([s("x", ["https://acme.test/"])], "acme")).toBe(0);
    expect(countMentions([s("anything")], "  ")).toBe(0);
  });
  it("a domain does not match a host that only ends with the same letters", () => {
    expect(countMentions([s("x", ["https://notexample-shop.test/"])], "example-shop.test")).toBe(0);
  });
});

describe("collectSourceLinks", () => {
  it("keeps http(s) links once, cited first, drops other schemes", () => {
    const links = collectSourceLinks([
      s("a", ["https://b.test/", "javascript:alert(1)", "ftp://x.test/"], ["https://a.test/"]),
      s("b", ["https://a.test/", "not a url"], []),
    ]);
    expect(links.map((l) => l.url)).toEqual(["https://a.test/", "https://b.test/"]);
  });
  it("caps at 20 links", () => {
    const urls = Array.from({ length: 30 }, (_, i) => `https://s${String(i)}.test/`);
    expect(collectSourceLinks([s("a", urls)])).toHaveLength(20);
  });
});
