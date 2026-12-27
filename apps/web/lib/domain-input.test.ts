import { describe, expect, it } from "vitest";
import { normalizeDomainInput } from "./domain-input";
import { normalizeDomain } from "./sites-service";

describe("normalizeDomainInput", () => {
  it("strips protocol, path, query, port and case", () => {
    expect(normalizeDomainInput("https://Example.com/path?x=1#top")).toBe("example.com");
    expect(normalizeDomainInput("  Example.COM  ")).toBe("example.com");
    expect(normalizeDomainInput("example.com/a/b")).toBe("example.com");
    expect(normalizeDomainInput("example.com?x=1")).toBe("example.com");
    expect(normalizeDomainInput("example.com#frag")).toBe("example.com");
    expect(normalizeDomainInput("www.example.com.")).toBe("www.example.com");
    expect(normalizeDomainInput("example.com:8080")).toBe("example.com");
  });
  it("rejects empty, single labels, IPs, spaces and junk", () => {
    for (const bad of [
      "",
      "   ",
      "localhost",
      "192.168.0.1",
      "exa mple.com",
      "http://",
      "-a.com",
      "a..com",
      "javascript:alert(1)",
    ]) {
      expect(normalizeDomainInput(bad)).toBeNull();
    }
  });
  it("takes an internationalised host to its ASCII form", () => {
    expect(normalizeDomainInput("مثال.السعودية")).toBe("xn--mgbh0fb.xn--mgberp4a5d4ar");
    expect(normalizeDomainInput("https://مثال.السعودية/مسار?x=1")).toBe(
      "xn--mgbh0fb.xn--mgberp4a5d4ar",
    );
    expect(normalizeDomainInput("مثال.السعودية:8080")).toBe("xn--mgbh0fb.xn--mgberp4a5d4ar");
    expect(normalizeDomainInput("موقع.شركة.السعودية")).toBe(
      "xn--4gbrim.xn--ogbpi5d.xn--mgberp4a5d4ar",
    );
  });
  it("refuses an internationalised host that is not a plain host", () => {
    for (const bad of ["مثال@evil.com", "مثال .com", "مثال", "مثال.123"]) {
      expect(normalizeDomainInput(bad)).toBeNull();
    }
  });
  it("agrees with the server-side normalizer", () => {
    for (const value of [
      "https://Example.com/x",
      "example.com",
      "bad host",
      "1.2.3.4",
      "a.b.co.uk",
      "مثال.السعودية",
      "https://موقع.شركة.السعودية/x",
    ]) {
      expect(normalizeDomainInput(value)).toBe(normalizeDomain(value));
    }
  });
});
