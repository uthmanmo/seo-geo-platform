import { describe, expect, it } from "vitest";
import { normalizeDomain, siteDisplayName } from "./sites-service";

describe("normalizeDomain", () => {
  it("takes urls and bare hosts to a lowercase host", () => {
    expect(normalizeDomain("https://Example.COM/path?q=1")).toBe("example.com");
    expect(normalizeDomain("  www.example.com. ")).toBe("www.example.com");
    expect(normalizeDomain("example.com:8080/x")).toBe("example.com");
  });
  it("takes an internationalised host to its ASCII form", () => {
    expect(normalizeDomain("مثال.السعودية")).toBe("xn--mgbh0fb.xn--mgberp4a5d4ar");
    expect(normalizeDomain("https://مثال.السعودية")).toBe("xn--mgbh0fb.xn--mgberp4a5d4ar");
    expect(normalizeDomain("xn--mgbh0fb.xn--mgberp4a5d4ar")).toBe("xn--mgbh0fb.xn--mgberp4a5d4ar");
  });
  it("refuses anything that is not a domain", () => {
    for (const bad of [
      "",
      "localhost",
      "1.2.3",
      "a b.com",
      "-x.example.com",
      "https://",
      "x@y.com",
      "مثال@evil.com",
      "مثال",
    ]) {
      expect(normalizeDomain(bad)).toBeNull();
    }
    expect(normalizeDomain("a".repeat(300) + ".com")).toBeNull();
    expect(normalizeDomain("ا".repeat(250) + ".com")).toBeNull();
  });
});

describe("siteDisplayName", () => {
  it("trims, collapses inner whitespace and keeps a real name", () => {
    expect(siteDisplayName("  My   shop ")).toBe("My shop");
    expect(siteDisplayName("متجر الرياض")).toBe("متجر الرياض");
  });
  it("treats an empty or missing value as no name", () => {
    expect(siteDisplayName("")).toBeUndefined();
    expect(siteDisplayName("   ")).toBeUndefined();
    expect(siteDisplayName(undefined)).toBeUndefined();
    expect(siteDisplayName(null)).toBeUndefined();
  });
  it("refuses a name that is not a string or is over the column limit", () => {
    expect(siteDisplayName(42)).toBe(false);
    expect(siteDisplayName(["a"])).toBe(false);
    expect(siteDisplayName("a".repeat(121))).toBe(false);
    expect(siteDisplayName("a".repeat(120))).toBe("a".repeat(120));
  });
});
