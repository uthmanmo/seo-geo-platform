import { describe, expect, it } from "vitest";
import { classifyIp, isBlockedHostname, parseIPv6 } from "./ip.ts";

const blocked = (a: string): boolean => !classifyIp(a).allowed;

describe("IPv4", () => {
  it.each([
    "0.0.0.0",
    "0.1.2.3",
    "10.0.0.1",
    "10.255.255.255",
    "100.64.0.1",
    "100.100.100.200",
    "100.127.255.255",
    "127.0.0.1",
    "127.255.255.254",
    "169.254.169.254",
    "169.254.0.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.0.0.1",
    "192.0.2.5",
    "192.168.0.1",
    "192.168.255.255",
    "198.18.0.1",
    "198.19.255.255",
    "198.51.100.1",
    "203.0.113.9",
    "224.0.0.1",
    "239.255.255.255",
    "240.0.0.1",
    "255.255.255.255",
  ])("blocks %s", (a) => {
    expect(blocked(a)).toBe(true);
  });

  it.each([
    "8.8.8.8",
    "1.1.1.1",
    "172.15.255.255",
    "172.32.0.1",
    "100.63.255.255",
    "100.128.0.1",
    "169.253.1.1",
    "193.0.0.1",
    "11.0.0.1",
    "126.255.255.255",
    "198.17.0.1",
    "198.20.0.1",
  ])("allows public %s (range edges are exact)", (a) => {
    expect(classifyIp(a).allowed).toBe(true);
  });
});

describe("IPv6", () => {
  it.each([
    "::",
    "::1",
    "0:0:0:0:0:0:0:1",
    "fe80::1",
    "fe80::abcd:1",
    "febf::1",
    "fc00::1",
    "fd00:ec2::254",
    "fdff::1",
    "ff02::1",
    "ff00::",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:10.0.0.1",
    "::ffff:8.8.8.8",
    "::127.0.0.1",
    "64:ff9b::7f00:1",
    "64:ff9b::808:808",
    "2001:db8::1",
    "2001::1",
    "2001:1::1",
    "2002:7f00:1::1",
    "2002::1",
    "fec0::1",
    "100::1",
    "[::1]",
    "3fff::1",
  ])("blocks %s", (a) => {
    expect(blocked(a)).toBe(true);
  });

  it.each(["2606:4700:4700::1111", "2001:4860:4860::8888", "2a00:1450:4001::200e", "2001:200::1"])(
    "allows public %s",
    (a) => {
      expect(classifyIp(a).allowed).toBe(true);
    },
  );

  it("parses forms correctly", () => {
    expect(parseIPv6("::1")).toEqual([...Array<number>(15).fill(0), 1]);
    expect(parseIPv6("::ffff:1.2.3.4")?.slice(10)).toEqual([255, 255, 1, 2, 3, 4]);
    expect(parseIPv6("1:2:3:4:5:6:7:8")?.length).toBe(16);
  });

  it("rejects zone ids and malformed literals (blocked, never allowed)", () => {
    for (const bad of [
      "fe80::1%eth0",
      "1:2:3:4:5:6:7:8:9",
      "::g",
      "1::2::3",
      ":::",
      "12345::1",
      "",
    ]) {
      expect(classifyIp(bad).allowed, bad).toBe(false);
    }
  });
});

describe("not an IP", () => {
  it("is blocked", () => {
    for (const bad of [
      "",
      "example.com",
      "1.2.3",
      "1.2.3.4.5",
      "256.1.1.1",
      "01.2.3.4x",
      "0x7f.0.0.1",
      "2130706433",
    ]) {
      expect(classifyIp(bad).allowed, bad).toBe(false);
    }
  });
});

describe("host names", () => {
  it.each([
    "localhost",
    "LOCALHOST",
    "localhost.",
    "a.localhost",
    "metadata.google.internal",
    "metadata",
    "instance-data",
    "db.internal",
    "printer.local",
    "x.home.arpa",
    "foo.localdomain",
  ])("blocks %s", (h) => {
    expect(isBlockedHostname(h)).toBe(true);
  });
  it.each(["example.com", "internal.example.com", "localhost.example.com", "notlocal.com"])(
    "allows %s",
    (h) => {
      expect(isBlockedHostname(h)).toBe(false);
    },
  );
});
