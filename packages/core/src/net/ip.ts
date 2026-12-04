import { isIP } from "node:net";

// IP classification for SSRF protection. Everything not clearly public is blocked.
// IPv4: explicit deny list. IPv6: allow only global unicast 2000::/3, minus documentation,
// IETF-assigned and 6to4 ranges. That rejects loopback, link-local, unique-local (which includes the
// AWS IPv6 metadata address), multicast, IPv4-mapped and NAT64 forms by construction.

export type IpVersion = 4 | 6;

const V4_BLOCKED: readonly string[] = [
  "0.0.0.0/8", // "this network"
  "10.0.0.0/8", // private
  "100.64.0.0/10", // carrier-grade NAT (also Alibaba metadata 100.100.100.200)
  "127.0.0.0/8", // loopback
  "169.254.0.0/16", // link-local, cloud metadata (169.254.169.254)
  "172.16.0.0/12", // private
  "192.0.0.0/24", // IETF protocol assignments
  "192.0.2.0/24", // documentation
  "192.88.99.0/24", // 6to4 relay (deprecated)
  "192.168.0.0/16", // private
  "198.18.0.0/15", // benchmarking
  "198.51.100.0/24", // documentation
  "203.0.113.0/24", // documentation
  "224.0.0.0/4", // multicast
  "240.0.0.0/4", // reserved, includes broadcast 255.255.255.255
];

const V6_ALLOWED: readonly string[] = ["2000::/3"];
const V6_BLOCKED_INSIDE_ALLOWED: readonly string[] = [
  "2001::/23", // IETF protocol assignments, Teredo
  "2001:db8::/32", // documentation
  "2002::/16", // 6to4 (embeds an IPv4 address)
  "3fff::/20", // documentation
];

export function parseIPv4(text: string): number[] | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(text);
  if (m === null) return null;
  const parts = m.slice(1, 5).map(Number);
  if (parts.some((n) => n > 255)) return null;
  return parts;
}

/** Parses an IPv6 literal into 16 bytes. Returns null on anything malformed. Zone ids are rejected. */
export function parseIPv6(input: string): number[] | null {
  let text = input;
  if (text.startsWith("[") && text.endsWith("]")) text = text.slice(1, -1);
  if (text.includes("%") || isIP(text) !== 6) return null;
  let tail: number[] = [];
  const lastColon = text.lastIndexOf(":");
  const maybeV4 = text.slice(lastColon + 1);
  if (maybeV4.includes(".")) {
    const v4 = parseIPv4(maybeV4);
    if (v4 === null) return null;
    tail = [((v4[0] ?? 0) << 8) | (v4[1] ?? 0), ((v4[2] ?? 0) << 8) | (v4[3] ?? 0)];
    text = `${text.slice(0, lastColon + 1)}0:0`;
  }
  const halves = text.split("::");
  if (halves.length > 2) return null;
  const toGroups = (s: string): string[] => (s === "" ? [] : s.split(":"));
  const head = toGroups(halves[0] ?? "");
  const rest = halves.length === 2 ? toGroups(halves[1] ?? "") : [];
  const missing = 8 - head.length - rest.length;
  if (halves.length === 1 ? head.length !== 8 : missing < 1) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...rest];
  if (groups.length !== 8) return null;
  const words = groups.map((g) => (/^[0-9a-fA-F]{1,4}$/.test(g) ? parseInt(g, 16) : Number.NaN));
  if (words.some((w) => Number.isNaN(w))) return null;
  if (tail.length === 2) {
    words[6] = tail[0] ?? 0;
    words[7] = tail[1] ?? 0;
  }
  return words.flatMap((w) => [w >> 8, w & 255]);
}

function matches(bytes: readonly number[], cidr: string): boolean {
  const [base, bitsText] = cidr.split("/") as [string, string];
  const baseBytes = base.includes(":") ? parseIPv6(base) : parseIPv4(base);
  if (baseBytes === null) throw new Error(`bad cidr ${cidr}`);
  let bits = Number(bitsText);
  for (let i = 0; i < baseBytes.length && bits > 0; i += 1) {
    const take = Math.min(8, bits);
    const mask = (0xff << (8 - take)) & 0xff;
    if (((bytes[i] ?? 0) & mask) !== ((baseBytes[i] ?? 0) & mask)) return false;
    bits -= take;
  }
  return true;
}

export interface IpVerdict {
  allowed: boolean;
  version: IpVersion | null;
  reason: string;
}

/** Decides whether a literal IP address may be connected to. Unparseable input is blocked. */
export function classifyIp(address: string): IpVerdict {
  const v4 = parseIPv4(address);
  if (v4 !== null) {
    const hit = V4_BLOCKED.find((cidr) => matches(v4, cidr));
    return hit === undefined
      ? { allowed: true, version: 4, reason: "public ipv4" }
      : { allowed: false, version: 4, reason: `ipv4 in ${hit}` };
  }
  const v6 = parseIPv6(address);
  if (v6 !== null) {
    if (!V6_ALLOWED.some((cidr) => matches(v6, cidr))) {
      return { allowed: false, version: 6, reason: "ipv6 outside global unicast 2000::/3" };
    }
    const hit = V6_BLOCKED_INSIDE_ALLOWED.find((cidr) => matches(v6, cidr));
    return hit === undefined
      ? { allowed: true, version: 6, reason: "public ipv6" }
      : { allowed: false, version: 6, reason: `ipv6 in ${hit}` };
  }
  return { allowed: false, version: null, reason: "not a valid ip address" };
}

const BLOCKED_HOST_SUFFIXES = [".localhost", ".local", ".internal", ".localdomain", ".home.arpa"];
const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata",
  "metadata.google.internal",
  "instance-data",
]);

/** Name-level block before any DNS lookup. DNS results are still checked after resolution. */
export function isBlockedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  // Single-label names ("redis", "intranet") resolve through search domains inside private networks.
  if (!host.includes(".")) return true;
  return BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s));
}
