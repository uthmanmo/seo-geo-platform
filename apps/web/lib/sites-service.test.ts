import { describe, expect, it } from "vitest";
import { normalizeDomain } from "./sites-service";

describe("normalizeDomain", () => {
  it("takes urls and bare hosts to a lowercase host", () => {
    expect(normalizeDomain("https://Example.COM/path?q=1")).toBe("example.com");
    expect(normalizeDomain("  www.example.com. ")).toBe("www.example.com");
    expect(normalizeDomain("example.com:8080/x")).toBe("example.com");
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
    ]) {
      expect(normalizeDomain(bad)).toBeNull();
    }
    expect(normalizeDomain("a".repeat(300) + ".com")).toBeNull();
  });
});
