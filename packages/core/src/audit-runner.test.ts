import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  FetchFailure,
  runAudit,
  safeFetchPage,
  sameHostRedirect,
  type AuditSink,
  type FindingRecord,
  type PageFetcher,
} from "./audit-runner.js";
import { createSafeFetch, safeFetch } from "./net/index.js";

// Fixture site served from 127.0.0.1. The test fetcher below talks to it directly (test only).
// The production fetcher (safeFetch) must REFUSE that loopback address: tested at the end.

const page = (title: string, body: string): string =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="d"><meta name="viewport" content="x"><link rel="canonical" href="/"></head><body><h1>${title}</h1>${body}</body></html>`;

const SITE: Record<string, { status?: number; type?: string; body: string; location?: string }> = {
  "/robots.txt": { type: "text/plain", body: "User-agent: *\nDisallow: /private\n" },
  "/": {
    type: "text/html",
    body: page(
      "Home",
      '<a href="/a">a</a><a href="/b#frag">b</a><a href="/private/x">p</a><a href="https://other.example.test/">o</a><a href="/missing">m</a><a href="/redir">r</a><a href="/file.pdf">f</a><a href="/loop">l</a>',
    ),
  },
  "/a": {
    type: "text/html",
    body: "<html><head></head><body><h2>no title no h1</h2><a href='/'>home</a><a href='/deep1'>d</a></body></html>",
  },
  "/b": { type: "text/html", body: page("B", "") },
  "/deep1": { type: "text/html", body: page("Deep", '<a href="/deep2">d2</a>') },
  "/deep2": { type: "text/html", body: page("Deeper", "") },
  "/private/x": { type: "text/html", body: page("secret", "") },
  "/redir": { status: 302, body: "", location: "http://other.example.test/x" },
  "/file.pdf": { type: "application/pdf", body: "%PDF" },
  "/loop": { type: "text/html", body: page("Loop", '<a href="/loop?x=1">again</a>') },
};
let server: Server;
let origin = "";
const hits: string[] = [];

beforeAll(async () => {
  server = createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0] ?? "/";
    hits.push(req.url ?? "");
    const e = SITE[path];
    if (e === undefined) {
      res.writeHead(404, { "content-type": "text/plain" }).end("nope");
      return;
    }
    res.writeHead(e.status ?? 200, {
      "content-type": e.type ?? "text/html",
      ...(e.location === undefined ? {} : { location: e.location }),
    });
    res.end(e.body);
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  origin = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;
});
afterAll(
  () =>
    new Promise<void>((r) =>
      server.close(() => {
        r();
      }),
    ),
);

/** Test-only fetcher: plain fetch, no redirect following, so a 302 is reported as a final answer from the origin. */
const localFetcher: PageFetcher = async (url) => {
  const r = await fetch(url, { redirect: "manual" });
  const loc = r.headers.get("location");
  return {
    status: r.status,
    contentType: r.headers.get("content-type") ?? "",
    body: await r.text(),
    url: loc !== null && r.status >= 300 && r.status < 400 ? loc : url,
  };
};

class MemorySink implements AuditSink {
  log: string[] = [];
  findings: FindingRecord[] = [];
  result?: { status: string; pagesFound: number; failureCode?: string };
  start(): Promise<void> {
    this.log.push("start");
    return Promise.resolve();
  }
  add(f: FindingRecord[]): Promise<void> {
    this.findings.push(...f);
    return Promise.resolve();
  }
  finish(r: {
    status: "completed" | "failed" | "canceled";
    pagesFound: number;
    failureCode?: string;
  }): Promise<void> {
    this.log.push("finish");
    this.result = r;
    return Promise.resolve();
  }
}
const base = () => ({ origin, productToken: "TestOnlyPlaceholderBot", maxPages: 50, maxDepth: 5 });
const codesFor = (s: MemorySink, path: string) =>
  s.findings.filter((f) => new URL(f.url).pathname === path).map((f) => f.code);

describe("runAudit against the local fixture site", () => {
  it("crawls, honours robots, stays on the origin and records findings", async () => {
    hits.length = 0;
    const sink = new MemorySink();
    const out = await runAudit({ ...base(), fetchPage: localFetcher, sink });
    expect(out.status).toBe("completed");
    expect(sink.log).toEqual(["start", "finish"]);
    const paths = hits.map((h) => h.split("?")[0]);
    expect(paths).toContain("/robots.txt");
    expect(paths).not.toContain("/private/x"); // robots
    expect(codesFor(sink, "/a")).toEqual(
      expect.arrayContaining(["title_missing", "description_missing", "h1_missing"]),
    );
    expect(codesFor(sink, "/missing")).toEqual(["http_status_404"]);
    expect(codesFor(sink, "/redir")).toEqual(["redirect_other_origin"]);
    expect(codesFor(sink, "/b")).toEqual(["eeat_not_https"]); // clean page; the local fixture is plain http
    expect(hits.filter((h) => h.startsWith("/file.pdf"))).toHaveLength(1); // fetched once, not audited
    expect(codesFor(sink, "/file.pdf")).toEqual([]);
  });
  it("records bounded progress for handled page attempts without affecting the result", async () => {
    const sink = new MemorySink();
    const attempts: string[] = [];
    const checkpoints: [number, number][] = [];
    const links = Array.from({ length: 11 }, (_, i) => `<a href="/p${String(i)}">x</a>`).join("");
    const out = await runAudit({
      ...base(),
      origin: "https://progress.example.test",
      fetchPage: (url) => {
        const path = new URL(url).pathname;
        if (path !== "/robots.txt") attempts.push(path);
        const body =
          path === "/robots.txt" ? "User-agent: *\n" : page("Fixture", path === "/" ? links : "");
        return Promise.resolve({ url, status: 200, contentType: "text/html", body });
      },
      sink: Object.assign(sink, {
        progress: (count: number) => {
          checkpoints.push([count, attempts.length]);
          return count === 1
            ? Promise.reject(new Error("fictional write fault"))
            : Promise.resolve();
        },
      }),
    });
    expect(checkpoints).toEqual([
      [1, 1],
      [10, 10],
    ]);
    expect(out).toMatchObject({ status: "completed", pages: 12, analyzedPages: 12 });
    expect(sink.result).toEqual({ status: "completed", pagesFound: 12 });
  });
  it("does not fetch the same URL twice and ends on a link loop", async () => {
    hits.length = 0;
    await runAudit({ ...base(), fetchPage: localFetcher, sink: new MemorySink() });
    expect(hits.filter((h) => h === "/a")).toHaveLength(1);
    expect(hits.filter((h) => h.startsWith("/loop")).length).toBeLessThanOrEqual(2);
  });
  it("respects the page cap and the depth cap", async () => {
    hits.length = 0;
    const capped = await runAudit({
      ...base(),
      maxPages: 3,
      fetchPage: localFetcher,
      sink: new MemorySink(),
    });
    expect(capped.pages).toBe(3);
    hits.length = 0;
    await runAudit({ ...base(), maxDepth: 1, fetchPage: localFetcher, sink: new MemorySink() });
    expect(hits.map((h) => h.split("?")[0])).not.toContain("/deep2");
  });
  it("can be stopped between pages and closes as canceled", async () => {
    let n = 0;
    const sink = new MemorySink();
    const out = await runAudit({
      ...base(),
      fetchPage: localFetcher,
      sink,
      shouldStop: () => ++n > 2,
    });
    expect(out.status).toBe("canceled");
    expect(sink.result?.status).toBe("canceled");
  });

  it("an async stop signal (database backed) ends the run as canceled before the next page", async () => {
    let n = 0;
    const sink = new MemorySink();
    const out = await runAudit({
      ...base(),
      fetchPage: localFetcher,
      sink,
      shouldStop: () => Promise.resolve(++n > 2),
    });
    expect(out.status).toBe("canceled");
    expect(sink.result?.status).toBe("canceled");
  });
});

describe("robots outcomes and failures", () => {
  const fake =
    (
      map: Record<string, Partial<{ status: number; body: string; fail: string; type: string }>>,
    ): PageFetcher =>
    (url) => {
      const e = map[new URL(url).pathname];
      if (e === undefined)
        return Promise.resolve({ status: 404, contentType: "text/plain", body: "", url });
      if (e.fail !== undefined) return Promise.reject(new FetchFailure(e.fail));
      return Promise.resolve({
        status: e.status ?? 200,
        contentType: e.type ?? "text/html",
        body: e.body ?? "",
        url,
      });
    };
  it("robots 5xx or unreachable: the run fails and nothing else is fetched", async () => {
    for (const r of [{ status: 503 }, { fail: "timeout" }]) {
      const seen: string[] = [];
      const f = fake({ "/robots.txt": r });
      const sink = new MemorySink();
      const out = await runAudit({
        ...base(),
        origin: "https://a.example.test",
        sink,
        fetchPage: (u) => {
          seen.push(u);
          return f(u);
        },
      });
      expect(out).toMatchObject({ status: "failed", failureCode: "robots_unreachable" });
      expect(seen).toEqual(["https://a.example.test/robots.txt"]);
    }
  });
  it("robots 404 means allowed; robots that blocks the start page ends the run clean", async () => {
    const ok = new MemorySink();
    await runAudit({
      ...base(),
      origin: "https://a.example.test",
      sink: ok,
      fetchPage: fake({ "/": { body: "<html></html>" } }),
    });
    expect(ok.result?.status).toBe("completed");
    const blocked = new MemorySink();
    await runAudit({
      ...base(),
      origin: "https://a.example.test",
      sink: blocked,
      fetchPage: fake({
        "/robots.txt": { body: "user-agent: *\ndisallow: /" },
        "/": { body: "x" },
      }),
    });
    expect(blocked.findings.map((f) => f.code)).toEqual(["start_disallowed"]);
  });
  it("a named AI crawler blocked in robots.txt is a finding and the crawl continues", async () => {
    const sink = new MemorySink();
    const out = await runAudit({
      ...base(),
      origin: "https://a.example.test",
      sink,
      fetchPage: fake({
        "/robots.txt": { body: "User-agent: GPTBot\nDisallow: /\n" },
        "/": { body: "<html><body>hello</body></html>" },
      }),
    });
    expect(out.status).toBe("completed");
    const f = sink.findings.find((x) => x.code === "ai_crawler_blocked");
    expect(f).toMatchObject({ source: "robots", detail: "GPTBot" });
    expect(sink.findings.some((x) => x.code === "title_missing")).toBe(true);
  });
  it("a fetch failure on a page is a finding, not a crash", async () => {
    const sink = new MemorySink();
    const out = await runAudit({
      ...base(),
      origin: "https://a.example.test",
      sink,
      fetchPage: fake({ "/": { fail: "blocked_address" } }),
    });
    expect(out.status).toBe("completed");
    expect(sink.findings.map((f) => f.code)).toEqual(["fetch_blocked_address"]);
  });
  it("a sink failure closes the run as failed with a fixed code", async () => {
    const sink = new MemorySink();
    sink.add = () => Promise.reject(new Error("db down: secret detail"));
    const out = await runAudit({ ...base(), fetchPage: localFetcher, sink });
    expect(out).toMatchObject({ status: "failed", failureCode: "runner_error" });
    expect(JSON.stringify(out)).not.toContain("secret");
    expect(sink.result?.failureCode).toBe("runner_error");
  });
});

describe("production fetcher (safeFetch)", () => {
  it("refuses the loopback fixture server: SSRF protection is not bypassed", async () => {
    const f = safeFetchPage({
      userAgent: "TestOnlyPlaceholderBot",
      maxBytes: 100_000,
      timeoutMs: 2000,
    });
    await expect(f(`${origin}/`)).rejects.toMatchObject({
      code: expect.stringMatching(/blocked_address|blocked_host|bad_port/) as string,
    });
    const sink = new MemorySink();
    const out = await runAudit({ ...base(), fetchPage: f, sink });
    expect(out).toMatchObject({ status: "failed", failureCode: "robots_unreachable" });
  });
  it("maps a safeFetch result and sends a fixed user agent and caps", async () => {
    let seen: { url: string; headers?: Record<string, string>; maxBytes?: number } | undefined;
    const f = safeFetchPage({
      userAgent: "TestOnlyPlaceholderBot",
      maxBytes: 1234,
      timeoutMs: 500,
      fetch: (url, o) => {
        seen = {
          url,
          ...(o.headers === undefined ? {} : { headers: o.headers }),
          ...(o.maxBytes === undefined ? {} : { maxBytes: o.maxBytes }),
        };
        return Promise.resolve({
          status: 200,
          headers: { "content-type": "text/html" },
          body: Buffer.from("héllo"),
          url,
          redirects: 0,
        });
      },
    });
    const r = await f("https://a.example.test/");
    expect(r).toEqual({
      status: 200,
      contentType: "text/html",
      body: "héllo",
      url: "https://a.example.test/",
    });
    expect(seen?.headers?.["user-agent"]).toBe("TestOnlyPlaceholderBot");
    expect(seen?.maxBytes).toBe(1234);
  });
  it("a real safeFetch with a faked resolver and transport serves a public-looking name", async () => {
    const sf = createSafeFetch({
      resolver: () => Promise.resolve([{ address: "93.184.216.34", family: 4 as const }]),
      transport: () =>
        Promise.resolve({
          status: 200,
          headers: { "content-type": "text/html" },
          body: Buffer.from("<html></html>"),
        }),
    });
    const f = safeFetchPage({ userAgent: "x", maxBytes: 1000, timeoutMs: 500, fetch: sf });
    expect((await f("https://public.example.test/")).status).toBe(200);
    expect(typeof safeFetch).toBe("function");
  });
  it("safeFetchPage refuses a cross-host redirect before any request to the target", async () => {
    const seen: string[] = [];
    const sf = createSafeFetch({
      resolver: (h) => {
        seen.push(`dns:${h}`);
        return Promise.resolve([{ address: "93.184.216.34", family: 4 as const }]);
      },
      transport: (req) => {
        seen.push(`req:${req.url.hostname}`);
        return Promise.resolve({
          status: 301,
          headers: { location: "https://other.example.test/" },
          body: Buffer.from(""),
        });
      },
    });
    const f = safeFetchPage({ userAgent: "x", maxBytes: 1000, timeoutMs: 500, fetch: sf });
    const r = await f("https://a.example.test/");
    expect(r.refusedRedirect).toBe("https://other.example.test/");
    expect(seen).toEqual(["dns:a.example.test", "req:a.example.test"]);
  });
  it("safeFetchPage follows http to https on the same host", () => {
    expect(
      sameHostRedirect(new URL("http://a.example.test/"), new URL("https://a.example.test/x")),
    ).toBe(true);
    expect(
      sameHostRedirect(new URL("https://a.example.test/"), new URL("http://a.example.test/")),
    ).toBe(false);
    expect(
      sameHostRedirect(new URL("https://a.example.test/"), new URL("https://www.a.example.test/")),
    ).toBe(false);
  });
});
