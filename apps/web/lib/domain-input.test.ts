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
  it("agrees with the server-side normalizer", () => {
    for (const value of [
      "https://Example.com/x",
      "example.com",
      "bad host",
      "1.2.3.4",
      "a.b.co.uk",
    ]) {
      expect(normalizeDomainInput(value)).toBe(normalizeDomain(value));
    }
  });
});
