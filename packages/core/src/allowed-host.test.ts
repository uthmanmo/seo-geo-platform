import { describe, expect, it } from "vitest";
import { isAllowedHost, isAllowedUrl } from "./allowed-host.ts";
import { sameSite } from "./site-verification.ts";

// The rule as it was written in site-verification.ts before it was moved. Kept here as the oracle.
function oldSameSite(finalUrl: string, domain: string): boolean {
  try {
    const host = new URL(finalUrl).hostname.toLowerCase();
    return host === domain || host === `www.${domain}`;
  } catch {
    return false;
  }
}

const HOSTS = [
  "example.com",
  "www.example.com",
  "WWW.EXAMPLE.COM",
  "example.com.evil.test",
  "evil-example.com",
  "wwwexample.com",
  "www.www.example.com",
  "sub.example.com",
  "example.com.",
  "xn--example.com",
  "EXAMPLE.com",
  "example.co",
  "127.0.0.1",
  "[::1]",
];
const DOMAINS = ["example.com", "example.co", "a.example.com"];
const SCHEMES = ["https://", "http://", "ftp://", "//", ""];

describe("shared allowed-host rule", () => {
  it("gives the same answer as the old site-verification rule on every combination", () => {
    let n = 0;
    for (const d of DOMAINS)
      for (const h of HOSTS)
        for (const sch of SCHEMES)
          for (const tail of ["", "/x?y=1", ":8443/", "@evil.test/", "\\@evil.test"]) {
            const url = `${sch}${h}${tail}`;
            expect(sameSite(url, d)).toBe(oldSameSite(url, d));
            expect(isAllowedUrl(url, d)).toBe(oldSameSite(url, d));
            n += 1;
          }
    expect(n).toBeGreaterThan(900);
  });
  it("allows only the domain and its www form", () => {
    expect(isAllowedHost("example.com", "example.com")).toBe(true);
    expect(isAllowedHost("www.example.com", "example.com")).toBe(true);
    expect(isAllowedHost("example.com.evil.test", "example.com")).toBe(false);
    expect(isAllowedHost("sub.example.com", "example.com")).toBe(false);
    expect(isAllowedHost("evilexample.com", "example.com")).toBe(false);
  });
});
