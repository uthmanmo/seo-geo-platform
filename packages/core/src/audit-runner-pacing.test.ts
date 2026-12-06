import { describe, expect, it } from "vitest";
import {
  parseRetryAfter,
  runAudit,
  type AuditSink,
  type FindingRecord,
  type PageFetcher,
  type PageResponse,
} from "./audit-runner.ts";

// WO-P1-02B: pacing, run time limit, 429/503 handling. Fake clock, fake fetcher, no network.

const html = (links: string[]): string =>
  `<!doctype html><html lang="en"><head><title>t</title></head><body><h1>t</h1>${links
    .map((l) => `<a href="${l}">x</a>`)
    .join("")}</body></html>`;

class Sink implements AuditSink {
  findings: FindingRecord[] = [];
  result?: { status: string; pagesFound: number; failureCode?: string };
  start(): Promise<void> {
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
  }) {
    this.result = r;
    return Promise.resolve();
  }
}

function setup(answers: (url: string, n: number) => Partial<PageResponse>) {
  let t = 1_000_000;
  const sleeps: number[] = [];
  const starts: number[] = [];
  const calls: string[] = [];
  const fetchPage: PageFetcher = (url) => {
    starts.push(t);
    calls.push(url);
    const n = calls.filter((c) => c === url).length;
    return Promise.resolve({
      status: 200,
      contentType: "text/html",
      body: html([]),
      url,
      ...answers(url, n),
    });
  };
  return {
    sleeps,
    starts,
    calls,
    now: () => t,
    sleep: (ms: number) => {
      sleeps.push(ms);
      t += ms;
      return Promise.resolve();
    },
    tick: (ms: number) => {
      t += ms;
    },
    fetchPage,
  };
}
const O = "https://site.example.test";
const robotsOk = (url: string): Partial<PageResponse> =>
  url.endsWith("/robots.txt") ? { contentType: "text/plain", body: "User-agent: *\nAllow: /" } : {};
const base = { origin: O, productToken: "TestOnlyPlaceholderBot", maxPages: 10, maxDepth: 3 };

describe("parseRetryAfter", () => {
  it("reads seconds and dates, and rejects junk", () => {
    expect(parseRetryAfter("7", 0)).toBe(7000);
    expect(parseRetryAfter("Thu, 01 Jan 1970 00:00:10 GMT", 4000)).toBe(6000);
    expect(parseRetryAfter("Thu, 01 Jan 1970 00:00:01 GMT", 4000)).toBe(0);
    expect(parseRetryAfter("soon", 0)).toBeNull();
    expect(parseRetryAfter("-5", 0)).toBeNull();
    expect(parseRetryAfter(undefined, 0)).toBeNull();
  });
});

describe("pacing", () => {
  it("with no options nothing sleeps (old behaviour)", async () => {
    const s = setup(robotsOk);
    const out = await runAudit({ ...base, ...s, sink: new Sink() });
    expect(out.status).toBe("completed");
    expect(s.sleeps).toEqual([]);
  });
  it("keeps minDelayMs between request starts", async () => {
    const s = setup((url) =>
      url.endsWith("/robots.txt")
        ? robotsOk(url)
        : url === `${O}/`
          ? { body: html(["/a", "/b"]) }
          : {},
    );
    await runAudit({ ...base, ...s, minDelayMs: 500, sink: new Sink() });
    expect(s.calls.length).toBe(4);
    for (let i = 1; i < s.starts.length; i += 1)
      expect((s.starts[i] ?? 0) - (s.starts[i - 1] ?? 0)).toBeGreaterThanOrEqual(500);
  });
});

describe("run time limit", () => {
  it("ends the run as failed with time_limit and a finding", async () => {
    const s = setup((url) =>
      url.endsWith("/robots.txt")
        ? robotsOk(url)
        : url === `${O}/`
          ? { body: html(["/a", "/b", "/c"]) }
          : {},
    );
    const sink = new Sink();
    const out = await runAudit({ ...base, ...s, minDelayMs: 400, maxRunMs: 1000, sink });
    expect(out.status).toBe("failed");
    expect(out.failureCode).toBe("time_limit");
    expect(sink.findings.some((f) => f.code === "crawl_time_limit")).toBe(true);
    expect(sink.result?.failureCode).toBe("time_limit");
    expect(s.calls.length).toBeLessThan(5);
  });
});

describe("429 and 503", () => {
  const limited = (url: string, n: number): Partial<PageResponse> =>
    url === `${O}/` && n <= 2 ? { status: 429, retryAfter: "2" } : robotsOk(url);

  it("waits out Retry-After and carries on", async () => {
    const s = setup(limited);
    const out = await runAudit({ ...base, ...s, maxRetries: 3, sink: new Sink() });
    expect(out.status).toBe("completed");
    expect(s.sleeps).toEqual([2000, 2000]);
  });
  it("stops with rate_limited after the retries are used up", async () => {
    const s = setup((url) => (url === `${O}/` ? { status: 503 } : robotsOk(url)));
    const sink = new Sink();
    const out = await runAudit({ ...base, ...s, maxRetries: 2, minDelayMs: 100, sink });
    expect(out.failureCode).toBe("rate_limited");
    expect(s.calls.filter((c) => c === `${O}/`)).toHaveLength(3);
    expect(sink.findings.map((f) => f.code)).toContain("crawl_rate_limited");
  });
  it("maxRetries 0 stops at the first 429", async () => {
    const s = setup((url) => (url === `${O}/` ? { status: 429 } : robotsOk(url)));
    const out = await runAudit({ ...base, ...s, maxRetries: 0, sink: new Sink() });
    expect(out.failureCode).toBe("rate_limited");
    expect(s.calls.filter((c) => c === `${O}/`)).toHaveLength(1);
  });
  it("refuses a Retry-After longer than the cap or the run budget, without sleeping", async () => {
    const a = setup((url) =>
      url === `${O}/` ? { status: 429, retryAfter: "3600" } : robotsOk(url),
    );
    const o1 = await runAudit({
      ...base,
      ...a,
      maxRetries: 3,
      retryAfterMaxMs: 10_000,
      sink: new Sink(),
    });
    expect(o1.failureCode).toBe("rate_limited");
    expect(a.sleeps).toEqual([]);
    const b = setup((url) =>
      url === `${O}/` ? { status: 429, retryAfter: "3600" } : robotsOk(url),
    );
    const o2 = await runAudit({ ...base, ...b, maxRetries: 3, maxRunMs: 60_000, sink: new Sink() });
    expect(o2.failureCode).toBe("rate_limited");
    expect(b.sleeps).toEqual([]);
  });
  it("a 429 on robots.txt also ends the run as rate_limited", async () => {
    const s = setup((url) => (url.endsWith("/robots.txt") ? { status: 429 } : {}));
    const out = await runAudit({ ...base, ...s, maxRetries: 1, sink: new Sink() });
    expect(out.failureCode).toBe("rate_limited");
    expect(s.calls.filter((c) => c === `${O}/`)).toHaveLength(0);
  });
  it("without maxRetries a 429 is an ordinary http_status finding (unchanged)", async () => {
    const s = setup((url) => (url === `${O}/` ? { status: 429 } : robotsOk(url)));
    const sink = new Sink();
    const out = await runAudit({ ...base, ...s, sink });
    expect(out.status).toBe("completed");
    expect(sink.findings.map((f) => f.code)).toContain("http_status_429");
  });
});
