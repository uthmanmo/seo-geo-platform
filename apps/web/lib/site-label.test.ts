import { describe, expect, it } from "vitest";
import { normalizeDomainInput } from "./domain-input";
import { siteLabel, siteTitle } from "./site-label";

describe("siteLabel", () => {
  it("shows a punycode host in the Unicode form its owner typed", () => {
    expect(siteLabel("xn--mgbh0fb.xn--mgberp4a5d4ar")).toBe("مثال.السعودية");
    expect(siteLabel("www.xn--4gbrim.xn--mgberp4a5d4ar")).toBe("www.موقع.السعودية");
  });

  it("keeps a plain ASCII host exactly as stored", () => {
    expect(siteLabel("example.com")).toBe("example.com");
    expect(siteLabel("www.example.com")).toBe("www.example.com");
  });

  it("falls back to the stored host when a punycode label cannot be read", () => {
    expect(siteLabel("xn--.com")).toBe("xn--.com");
  });

  it("never changes the host the DNS and ownership check use", () => {
    for (const stored of [
      "xn--mgbh0fb.xn--mgberp4a5d4ar",
      "www.xn--4gbrim.xn--mgberp4a5d4ar",
      "example.com",
    ]) {
      expect(normalizeDomainInput(siteLabel(stored))).toBe(stored);
    }
  });
});

describe("siteTitle", () => {
  it("uses the name the owner typed and keeps the domain underneath", () => {
    expect(siteTitle({ domain: "example.com", displayName: "My shop" })).toEqual({
      title: "My shop",
      secondary: "example.com",
    });
    expect(siteTitle({ domain: "xn--mgbh0fb.xn--mgberp4a5d4ar", displayName: "متجري" })).toEqual({
      title: "متجري",
      secondary: "مثال.السعودية",
    });
  });

  it("shows a site that was never named once, as its domain", () => {
    expect(siteTitle({ domain: "example.com", displayName: "example.com" })).toEqual({
      title: "example.com",
      secondary: null,
    });
    expect(siteTitle({ domain: "xn--mgbh0fb.xn--mgberp4a5d4ar", displayName: "" })).toEqual({
      title: "مثال.السعودية",
      secondary: null,
    });
    expect(siteTitle({ domain: "example.com" })).toEqual({ title: "example.com", secondary: null });
  });
});
