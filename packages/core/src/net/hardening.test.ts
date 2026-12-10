// Security hardening pass (2026-12-10): extra negative tests for the address and host guards.
// Every case here must be REFUSED. A case that starts to pass is a regression of the SSRF guard.
import { describe, expect, it } from "vitest";
import { isAllowedUrl } from "../allowed-host.ts";
import { classifyIp, isBlockedHostname } from "./ip.ts";

describe("classifyIp: addresses that reach internal services", () => {
  const blocked = [
    "169.254.169.254", // cloud metadata
    "169.254.0.1",
    "127.0.0.1",
    "127.255.255.254",
    "10.0.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "100.64.0.1", // carrier-grade NAT
    "0.0.0.0",
    "255.255.255.255",
    "224.0.0.1",
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd00:ec2::254", // AWS IPv6 metadata
    "::ffff:127.0.0.1", // IPv4-mapped loopback
    "::ffff:169.254.169.254", // IPv4-mapped metadata
    "::ffff:10.0.0.1",
    "64:ff9b::7f00:1", // NAT64 form of 127.0.0.1
  ];
  for (const address of blocked) {
    it(`blocks ${address}`, () => {
      expect(classifyIp(address).allowed).toBe(false);
    });
  }

  const malformed = [
    "",
    " ",
    "1.2.3",
    "1.2.3.4.5",
    "256.1.1.1",
    "1.2.3.-4",
    "0x7f.0.0.1", // hex octet
    "0177.0.0.1", // octal octet
    "2130706433", // decimal form of 127.0.0.1
    "127.1",
    "1.2.3.4/8",
    "1.2.3.4 ",
    "1.2.3.4\n",
    "fe80::1%eth0",
    "[::1]",
    "localhost",
    "example.com",
    ":::",
    "1::2::3",
  ];
  for (const address of malformed) {
    it(`blocks the malformed literal ${JSON.stringify(address)}`, () => {
      expect(classifyIp(address).allowed).toBe(false);
    });
  }

  it("still allows an ordinary public address, so the tests above are not vacuous", () => {
    expect(classifyIp("93.184.216.34").allowed).toBe(true);
    expect(classifyIp("2606:2800:220:1:248:1893:25c8:1946").allowed).toBe(true);
  });
});

describe("isBlockedHostname: names that resolve inside a private network", () => {
  for (const host of [
    "localhost",
    "LOCALHOST",
    "localhost.",
    "a.localhost",
    "printer.local",
    "db.internal",
    "metadata.google.internal",
    "metadata.google.internal.",
    "instance-data",
    "redis",
    "intranet",
    "router.home.arpa",
    "host.localdomain",
  ]) {
    it(`blocks ${host}`, () => {
      expect(isBlockedHostname(host)).toBe(true);
    });
  }
  it("allows a normal public name", () => {
    expect(isBlockedHostname("example.com")).toBe(false);
  });
});

describe("isAllowedUrl: lookalike hosts for a verified domain", () => {
  const domain = "example.com";
  for (const url of [
    "https://example.com.evil.test/",
    "https://evil.test/example.com",
    "https://evil.test/?u=example.com",
    "https://user@evil.test/@example.com",
    "https://example.com@evil.test/",
    "https://example.com:pass@evil.test/",
    "https://evilexample.com/",
    "https://wwwexample.com/",
    "https://sub.example.com/",
    "https://www.www.example.com/",
    "https://example.com.cn/",
    "https://exampIe.com/", // capital I, not l
    "https://exаmple.com/", // Cyrillic a
    "https://127.0.0.1/",
    "https://[::1]/",
    "//example.com.evil.test/",
    "not a url",
    "",
    "javascript:alert(1)//example.com",
  ]) {
    it(`refuses ${JSON.stringify(url)}`, () => {
      expect(isAllowedUrl(url, domain)).toBe(false);
    });
  }
  it("allows the domain and its www form only", () => {
    expect(isAllowedUrl("https://example.com/a", domain)).toBe(true);
    expect(isAllowedUrl("https://WWW.Example.com:8443/a", domain)).toBe(true);
  });
});
