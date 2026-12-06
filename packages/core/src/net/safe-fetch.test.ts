import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  SafeFetchError,
  createSafeFetch,
  pinnedTransport,
  safeFetch,
  type ResolvedAddress,
  type TransportRequest,
  type TransportResponse,
} from "./safe-fetch.ts";

type Handler = (req: TransportRequest) => TransportResponse | Promise<TransportResponse>;

function harness(dns: Record<string, string[]>, handler: Handler) {
  const resolved: string[] = [];
  const connected: { url: string; ip: string }[] = [];
  const fetcher = createSafeFetch({
    resolver: (host) => {
      resolved.push(host);
      const list = dns[host];
      if (list === undefined) return Promise.reject(new SafeFetchError("dns_failure", "nx"));
      return Promise.resolve(
        list.map((address): ResolvedAddress => ({
          address,
          family: address.includes(":") ? 6 : 4,
        })),
      );
    },
    transport: async (req) => {
      connected.push({ url: req.url.href, ip: req.address.address });
      return handler(req);
    },
  });
  return { fetcher, resolved, connected };
}

const ok = (body = "ok"): TransportResponse => ({
  status: 200,
  headers: {},
  body: Buffer.from(body),
});
const redirect = (to: string, status = 302): TransportResponse => ({
  status,
  headers: { location: to },
  body: Buffer.alloc(0),
});

async function code(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return e instanceof SafeFetchError ? e.code : `other:${String(e)}`;
  }
  return "no error";
}

describe("allowed fetches", () => {
  it("fetches a public host and connects to the checked IP, not the name", async () => {
    const h = harness({ "example.com": ["93.184.216.34"] }, () => ok("hello"));
    const r = await h.fetcher("https://example.com/path?q=1");
    expect(r.status).toBe(200);
    expect(r.body.toString()).toBe("hello");
    expect(h.connected).toEqual([{ url: "https://example.com/path?q=1", ip: "93.184.216.34" }]);
  });

  it("allows a public IPv6 literal and a public IPv4 literal without DNS", async () => {
    const h = harness({}, () => ok());
    await h.fetcher("http://8.8.8.8/");
    await h.fetcher("http://[2606:4700:4700::1111]/");
    expect(h.resolved).toEqual([]);
  });

  it("follows a normal redirect and reports the final URL", async () => {
    const h = harness({ "a.test": ["93.184.216.1"], "b.test": ["93.184.216.2"] }, (req) =>
      req.url.hostname === "a.test" ? redirect("https://b.test/final") : ok("done"),
    );
    const r = await h.fetcher("https://a.test/");
    expect(r.url).toBe("https://b.test/final");
    expect(r.redirects).toBe(1);
  });

  it("sends GET by default, no Accept-Encoding, and the caller cannot override Host", async () => {
    let seen: Record<string, string> = {};
    const h = harness({ "x.test": ["93.184.216.3"] }, (req) => {
      seen = req.headers;
      return ok();
    });
    await h.fetcher("https://x.test/", {
      headers: { "Accept-Encoding": "gzip", Host: "evil.test", "X-A": "1" },
    });
    expect(seen["accept-encoding"]).toBeUndefined();
    expect(seen.host).toBeUndefined();
    expect(seen["x-a"]).toBe("1");
  });
});

describe("SSRF suite: direct targets are blocked before any connection", () => {
  const targets: [string, string][] = [
    ["http://127.0.0.1/", "blocked_address"],
    ["http://127.1/", "blocked_address"],
    ["http://2130706433/", "blocked_address"],
    ["http://0x7f000001/", "blocked_address"],
    ["http://0177.0.0.1/", "blocked_address"],
    ["http://0/", "blocked_address"],
    ["http://127.0.0.1./", "blocked_address"],
    ["http://127。0。0。1/", "blocked_address"],
    ["http://①②⑦.0.0.1/", "blocked_address"],
    ["http://[0:0:0:0:0:0:0:1]/", "blocked_address"],
    ["http://10.0.0.5/", "blocked_address"],
    ["http://172.16.0.1/", "blocked_address"],
    ["http://192.168.1.1/", "blocked_address"],
    ["http://169.254.169.254/latest/meta-data/", "blocked_address"],
    ["http://100.100.100.200/", "blocked_address"],
    ["http://[::1]/", "blocked_address"],
    ["http://[::]/", "blocked_address"],
    ["http://[::ffff:127.0.0.1]/", "blocked_address"],
    ["http://[::ffff:7f00:1]/", "blocked_address"],
    ["http://[fd00:ec2::254]/", "blocked_address"],
    ["http://[fe80::1]/", "blocked_address"],
    ["http://[64:ff9b::7f00:1]/", "blocked_address"],
    ["http://localhost/", "blocked_host"],
    ["http://LOCALHOST./", "blocked_host"],
    ["http://app.localhost/", "blocked_host"],
    ["http://metadata.google.internal/computeMetadata/v1/", "blocked_host"],
    ["http://db.internal/", "blocked_host"],
    ["file:///etc/passwd", "bad_scheme"],
    ["ftp://example.com/", "bad_scheme"],
    ["gopher://example.com/", "bad_scheme"],
    ["data:text/plain,hi", "bad_scheme"],
    ["javascript:alert(1)", "bad_scheme"],
    ["http://user:pass@example.com/", "credentials_in_url"],
    ["http://example.com:22/", "bad_port"],
    ["http://example.com:6379/", "bad_port"],
    ["https://example.com:8443/", "bad_port"],
    ["not a url", "bad_url"],
    ["", "bad_url"],
    ["http:///x", "blocked_host"],
    ["http://intranet/", "blocked_host"],
    ["http://redis/", "blocked_host"],
  ];
  it.each(targets)("%s -> %s", async (url, expected) => {
    const h = harness({ "example.com": ["93.184.216.34"] }, () => ok());
    expect(await code(h.fetcher(url))).toBe(expected);
    expect(h.connected).toEqual([]);
  });

  it("rejects non-GET methods", async () => {
    const h = harness({ "example.com": ["93.184.216.34"] }, () => ok());
    expect(await code(h.fetcher("https://example.com/", { method: "POST" as "GET" }))).toBe(
      "bad_method",
    );
  });
});

describe("SSRF suite: DNS", () => {
  it("blocks a name that resolves to a private address", async () => {
    const h = harness({ "intranet.example.com": ["10.1.2.3"] }, () => ok());
    expect(await code(h.fetcher("https://intranet.example.com/"))).toBe("blocked_address");
    expect(h.connected).toEqual([]);
  });

  it("blocks when ANY answer is private (mixed public and private answers)", async () => {
    const h = harness({ "mixed.example.com": ["93.184.216.34", "169.254.169.254"] }, () => ok());
    expect(await code(h.fetcher("https://mixed.example.com/"))).toBe("blocked_address");
    const h2 = harness({ "mixed6.example.com": ["2606:4700:4700::1111", "::1"] }, () => ok());
    expect(await code(h2.fetcher("https://mixed6.example.com/"))).toBe("blocked_address");
  });

  it("DNS rebinding: resolves once and connects to the checked address, so a second answer is never used", async () => {
    let calls = 0;
    const connectedTo: string[] = [];
    const fetcher = createSafeFetch({
      // First answer public, any later answer private: the classic rebinding pattern.
      resolver: () => {
        calls += 1;
        return Promise.resolve([
          { address: calls === 1 ? "93.184.216.34" : "127.0.0.1", family: 4 as const },
        ]);
      },
      transport: (req) => {
        connectedTo.push(req.address.address);
        return Promise.resolve(ok());
      },
    });
    await fetcher("https://rebind.example.com/");
    expect(calls).toBe(1);
    expect(connectedTo).toEqual(["93.184.216.34"]);
  });

  it("rebinding across a redirect: every hop is resolved and checked again", async () => {
    const answers: Record<string, string[]> = {
      "first.example.com": ["93.184.216.34"],
      "second.example.com": ["127.0.0.1"],
    };
    const h = harness(answers, (req) =>
      req.url.hostname === "first.example.com" ? redirect("https://second.example.com/") : ok(),
    );
    expect(await code(h.fetcher("https://first.example.com/"))).toBe("blocked_address");
    expect(h.connected.map((c) => c.ip)).toEqual(["93.184.216.34"]);
  });

  it("DNS failure and empty answers are errors, not a fallback", async () => {
    const h = harness({ "empty.example.com": [] }, () => ok());
    expect(await code(h.fetcher("https://empty.example.com/"))).toBe("dns_failure");
    expect(await code(h.fetcher("https://nx.example.com/"))).toBe("dns_failure");
  });
});

describe("SSRF suite: redirects", () => {
  const dns = { "start.example.com": ["93.184.216.34"], "ok.example.com": ["93.184.216.35"] };

  it.each([
    ["http://127.0.0.1/admin", "blocked_address"],
    ["http://169.254.169.254/latest/meta-data/", "blocked_address"],
    ["http://[::1]/", "blocked_address"],
    ["http://localhost/", "blocked_host"],
    ["file:///etc/passwd", "bad_scheme"],
    ["gopher://127.0.0.1:6379/_x", "bad_scheme"],
    ["http://user:pw@ok.example.com/", "credentials_in_url"],
    ["http://ok.example.com:6379/", "bad_port"],
    ["//127.0.0.1/", "blocked_address"],
    ["http://2130706433/", "blocked_address"],
  ])("redirect to %s is blocked (%s)", async (target, expected) => {
    for (const status of [301, 302, 303, 307, 308]) {
      const h = harness(dns, (req) =>
        req.url.hostname === "start.example.com" ? redirect(target, status) : ok(),
      );
      expect(
        await code(h.fetcher("https://start.example.com/")),
        `${String(status)} ${target}`,
      ).toBe(expected);
      expect(h.connected).toHaveLength(1);
    }
  });

  it("stops redirect loops and long chains at maxRedirects", async () => {
    const h = harness(dns, () => redirect("https://start.example.com/again"));
    expect(await code(h.fetcher("https://start.example.com/"))).toBe("too_many_redirects");
    expect(h.connected).toHaveLength(6);
    const h2 = harness(dns, () => redirect("https://start.example.com/again"));
    expect(await code(h2.fetcher("https://start.example.com/", { maxRedirects: 0 }))).toBe(
      "too_many_redirects",
    );
    expect(h2.connected).toHaveLength(1);
  });

  it("rejects a redirect without a usable Location", async () => {
    const h = harness(dns, () => ({ status: 302, headers: {}, body: Buffer.alloc(0) }));
    expect(await code(h.fetcher("https://start.example.com/"))).toBe("bad_redirect");
    const h2 = harness(dns, () => redirect("http://[bad"));
    expect(await code(h2.fetcher("https://start.example.com/"))).toBe("bad_redirect");
  });

  it("strips Authorization and Cookie when a redirect changes origin, keeps them on the same origin", async () => {
    const seen: Record<string, string>[] = [];
    const h = harness(
      { "a.example.com": ["93.184.216.34"], "b.example.com": ["93.184.216.35"] },
      (req) => {
        seen.push(req.headers);
        if (req.url.pathname === "/") return redirect("/same");
        if (req.url.pathname === "/same") return redirect("https://b.example.com/other");
        return ok();
      },
    );
    await h.fetcher("https://a.example.com/", {
      headers: { Authorization: "Bearer x", Cookie: "s=1", "X-Keep": "1" },
    });
    expect(seen[1]?.authorization).toBe("Bearer x");
    expect(seen[2]?.authorization).toBeUndefined();
    expect(seen[2]?.cookie).toBeUndefined();
    expect(seen[2]?.["x-keep"]).toBe("1");
  });
});

describe("limits", () => {
  it("rejects a body over maxBytes", async () => {
    const h = harness({ "big.example.com": ["93.184.216.34"] }, () => ok("x".repeat(100)));
    expect(await code(h.fetcher("https://big.example.com/", { maxBytes: 99 }))).toBe("too_large");
    expect((await h.fetcher("https://big.example.com/", { maxBytes: 100 })).body.length).toBe(100);
  });

  it("times out a hanging transport and a hanging resolver", async () => {
    const hang = new Promise<never>(() => undefined);
    const slowTransport = createSafeFetch({
      resolver: () => Promise.resolve([{ address: "93.184.216.34", family: 4 }]),
      transport: () => hang,
    });
    expect(await code(slowTransport("https://x.example.com/", { timeoutMs: 50 }))).toBe("timeout");
    const slowDns = createSafeFetch({
      resolver: () => hang,
      transport: () => Promise.resolve(ok()),
    });
    expect(await code(slowDns("https://x.example.com/", { timeoutMs: 50 }))).toBe("timeout");
  });

  it("the timeout covers the whole redirect chain, not each hop", async () => {
    const f = createSafeFetch({
      resolver: () => Promise.resolve([{ address: "93.184.216.34", family: 4 }]),
      transport: async () => {
        await new Promise((r) => setTimeout(r, 40));
        return redirect("https://x.example.com/next");
      },
    });
    expect(await code(f("https://x.example.com/", { timeoutMs: 100, maxRedirects: 50 }))).toBe(
      "timeout",
    );
  });
});

describe("default user agent (WO-P1-01D)", () => {
  it("is neutral: no crawler product name, and a caller header replaces it", async () => {
    const seen: (string | undefined)[] = [];
    const f = createSafeFetch({
      resolver: () => Promise.resolve([{ address: "93.184.216.34", family: 4 }]),
      transport: (r) => {
        seen.push(r.headers["user-agent"]);
        return Promise.resolve(ok());
      },
    });
    await f("https://x.example.com/");
    await f("https://x.example.com/", { headers: { "User-Agent": "Custom/1 (+https://x.test/)" } });
    expect(seen[0]).toBe("site-verification/0");
    expect(seen[0]).not.toMatch(/rasad/i);
    expect(seen[1]).toBe("Custom/1 (+https://x.test/)");
  });
});

describe("real transport against a local server (pinnedTransport called directly)", () => {
  let server: http.Server;
  let port = 0;
  const hostsSeen: string[] = [];
  let hits = 0;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      hits += 1;
      hostsSeen.push(req.headers.host ?? "");
      if (req.url === "/big") {
        res.end("x".repeat(5000));
      } else if (req.url === "/gzip") {
        res.setHeader("content-encoding", "gzip");
        res.end("not really gzip");
      } else {
        res.setHeader("location", "/elsewhere");
        res.statusCode = 302;
        res.end("hi");
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => {
    server.close();
  });

  const req = (path: string, maxBytes = 1000): TransportRequest => ({
    url: new URL(`http://app.example.test:${String(port)}${path}`),
    address: { address: "127.0.0.1", family: 4 },
    method: "GET",
    headers: {},
    maxBytes,
    signal: new AbortController().signal,
  });

  it("connects to the pinned address while sending the original Host header, and does not follow redirects", async () => {
    const r = await pinnedTransport(req("/"));
    expect(r.status).toBe(302);
    expect(r.headers.location).toBe("/elsewhere");
    expect(hostsSeen.at(-1)).toBe(`app.example.test:${String(port)}`);
  });

  it("aborts a response over maxBytes", async () => {
    expect(await code(pinnedTransport(req("/big", 1000)))).toBe("too_large");
  });

  it("does not decode content-encoding (no decompression bomb path)", async () => {
    const r = await pinnedTransport(req("/gzip"));
    expect(r.body.toString()).toBe("not really gzip");
  });

  it("the public entry point refuses the same local server and never connects to it", async () => {
    const before = hits;
    expect(
      await code(safeFetch(`http://127.0.0.1:${String(port)}/`, { allowedPorts: [port] })),
    ).toBe("blocked_address");
    expect(
      await code(safeFetch(`http://localhost:${String(port)}/`, { allowedPorts: [port] })),
    ).toBe("blocked_host");
    expect(await code(safeFetch(`http://[::1]:${String(port)}/`, { allowedPorts: [port] }))).toBe(
      "blocked_address",
    );
    expect(hits).toBe(before);
  });
});

describe("redirect policy (WO-P1-02A)", () => {
  const dns = {
    "a.example.com": ["93.184.216.34"],
    "b.example.com": ["93.184.216.35"],
    "evil.example.com": ["93.184.216.36"],
  };

  it("default is unchanged: follows to another host", async () => {
    const h = harness(dns, (req) =>
      req.url.hostname === "a.example.com" ? redirect("https://b.example.com/x") : ok("done"),
    );
    const r = await h.fetcher("https://a.example.com/");
    expect(r.url).toBe("https://b.example.com/x");
    expect(r.refusedRedirect).toBeUndefined();
  });

  it("stop: returns the 3xx and never resolves or connects to the target host", async () => {
    const h = harness(dns, () => redirect("https://evil.example.com/steal"));
    const r = await h.fetcher("https://a.example.com/", { redirect: "stop" });
    expect(r.status).toBe(302);
    expect(r.refusedRedirect).toBe("https://evil.example.com/steal");
    expect(h.connected.map((c) => new URL(c.url).hostname)).toEqual(["a.example.com"]);
    expect(h.resolved).toEqual(["a.example.com"]);
  });

  it("predicate: a refused hop sends no request and no DNS lookup to the new host", async () => {
    const h = harness(dns, (req) =>
      req.url.hostname === "a.example.com" ? redirect("https://b.example.com/") : ok(),
    );
    const r = await h.fetcher("https://a.example.com/", {
      redirect: (from, to) => from.hostname === to.hostname,
    });
    expect(r.refusedRedirect).toBe("https://b.example.com/");
    expect(h.connected).toHaveLength(1);
    expect(h.resolved).not.toContain("b.example.com");
  });

  it("predicate: an allowed hop is followed", async () => {
    const h = harness(dns, (req) => (req.url.pathname === "/" ? redirect("/next") : ok("end")));
    const r = await h.fetcher("https://a.example.com/", {
      redirect: (from, to) => from.hostname === to.hostname,
    });
    expect(r.url).toBe("https://a.example.com/next");
    expect(r.redirects).toBe(1);
  });

  it("a predicate that throws refuses the hop", async () => {
    const h = harness(dns, () => redirect("https://b.example.com/"));
    const r = await h.fetcher("https://a.example.com/", {
      redirect: () => {
        throw new Error("boom");
      },
    });
    expect(r.refusedRedirect).toBe("https://b.example.com/");
    expect(h.connected).toHaveLength(1);
  });

  it("stop with a hostile target still throws on a bad scheme, credentials or port", async () => {
    for (const target of [
      "file:///etc/passwd",
      "https://u:p@b.example.com/",
      "https://b.example.com:6379/",
    ]) {
      const h = harness(dns, () => redirect(target));
      await expect(
        h.fetcher("https://a.example.com/", { redirect: "stop" }),
      ).rejects.toBeInstanceOf(SafeFetchError);
      expect(h.connected).toHaveLength(1);
    }
  });

  it("an internal target is never reported as a clean refusal that was resolved", async () => {
    const h = harness(dns, () => redirect("http://169.254.169.254/latest"));
    const r = await h.fetcher("https://a.example.com/", { redirect: "stop" });
    expect(r.refusedRedirect).toBe("http://169.254.169.254/latest");
    expect(h.connected).toHaveLength(1);
    const f = await harness(dns, () => redirect("http://169.254.169.254/latest"))
      .fetcher("https://a.example.com/")
      .catch((e: unknown) => e);
    expect((f as SafeFetchError).code).toBe("blocked_address");
  });

  it("falls back to the next checked address only on a connection error", async () => {
    const tried: string[] = [];
    const f = createSafeFetch({
      resolver: () =>
        Promise.resolve([
          { address: "93.184.216.34", family: 4 as const },
          { address: "93.184.216.35", family: 4 as const },
        ]),
      transport: (req) => {
        tried.push(req.address.address);
        if (req.address.address === "93.184.216.34")
          return Promise.reject(new SafeFetchError("network_error", "x"));
        return Promise.resolve(ok());
      },
    });
    expect((await f("https://a.example.com/")).status).toBe(200);
    expect(tried).toEqual(["93.184.216.34", "93.184.216.35"]);
  });

  it("does not fall back after too_large, and never to an unchecked address", async () => {
    const tried: string[] = [];
    const f = createSafeFetch({
      resolver: () =>
        Promise.resolve([
          { address: "93.184.216.34", family: 4 as const },
          { address: "93.184.216.35", family: 4 as const },
        ]),
      transport: (req) => {
        tried.push(req.address.address);
        return Promise.reject(new SafeFetchError("too_large", "x"));
      },
    });
    await expect(f("https://a.example.com/")).rejects.toMatchObject({ code: "too_large" });
    expect(tried).toHaveLength(1);
    const mixed = createSafeFetch({
      resolver: () =>
        Promise.resolve([
          { address: "93.184.216.34", family: 4 as const },
          { address: "10.0.0.1", family: 4 as const },
        ]),
      transport: () => Promise.reject(new SafeFetchError("network_error", "x")),
    });
    await expect(mixed("https://a.example.com/")).rejects.toMatchObject({
      code: "blocked_address",
    });
  });
});
