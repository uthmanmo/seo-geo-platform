/* eslint-disable @typescript-eslint/require-await -- test doubles return promises without awaiting */
import { describe, expect, it } from "vitest";
import type { PageFetcher } from "@seo-geo/core/audit-runner";
import type { FreeToolOutcome } from "@seo-geo/core/free-tool";
import { handleFreeToolCheck, type FreeToolHandlerDeps } from "./free-tool-handler";

const ORIGIN = "https://rasad.test";
const outcome: FreeToolOutcome = {
  score: 80,
  findings: [{ code: "title_missing", count: 1 }],
  blockedAiCrawlers: [],
  finalUrl: "https://example.test/",
  fetchedAt: "2026-12-10T00:00:00.000Z",
};
const okFetch: PageFetcher = async () => ({
  status: 200,
  contentType: "text/html",
  body: "<html><body>hi</body></html>",
  url: "https://example.test/",
});

function deps(over: Partial<FreeToolHandlerDeps> = {}) {
  const calls = { client: 0, global: 0, stored: 0, fetched: 0 };
  const d: FreeToolHandlerDeps = {
    enabled: true,
    appOrigin: ORIGIN,
    now: () => new Date("2026-12-10T00:00:00Z"),
    clientKey: () => "k",
    cached: async () => null,
    store: async () => {
      calls.stored += 1;
    },
    withinClientLimit: async () => {
      calls.client += 1;
      return true;
    },
    withinGlobalLimit: async () => {
      calls.global += 1;
      return true;
    },
    fetcher: () => async (u) => {
      calls.fetched += 1;
      return okFetch(u);
    },
    ...over,
  };
  return { d, calls };
}

const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(`${ORIGIN}/api/tools/ai-readiness`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("free tool handler", () => {
  it("is a 404 while the flag is off, before anything else runs", async () => {
    const { d, calls } = deps({ enabled: false });
    const r = await handleFreeToolCheck(req({ url: "example.test" }), d);
    expect(r.status).toBe(404);
    expect(calls.client + calls.fetched).toBe(0);
  });

  it("refuses another origin, a non-JSON body and bad bodies", async () => {
    const { d } = deps();
    expect(
      (await handleFreeToolCheck(req({ url: "a.test" }, { origin: "https://x.test" }), d)).status,
    ).toBe(403);
    expect((await handleFreeToolCheck(req("x", { "content-type": "text/plain" }), d)).status).toBe(
      415,
    );
    expect((await handleFreeToolCheck(req("{nope"), d)).status).toBe(400);
    expect((await handleFreeToolCheck(req({ url: 5 }), d)).status).toBe(400);
  });

  it("refuses private and redirect-style targets with one generic code and never fetches", async () => {
    const { d, calls } = deps();
    for (const url of [
      "http://127.0.0.1/",
      "http://169.254.169.254/",
      "https://localhost/",
      "http://10.1.1.1/",
    ]) {
      const r = await handleFreeToolCheck(req({ url }), d);
      expect(r.status).toBe(400);
      expect(await r.json()).toEqual({ code: "invalid_url" });
    }
    expect(calls.fetched + calls.client).toBe(0);
  });

  it("a cached answer is free: no limit is spent, nothing is fetched", async () => {
    const { d, calls } = deps({ cached: async () => outcome });
    const r = await handleFreeToolCheck(req({ url: "example.test" }), d);
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ cached: true });
    expect(calls.client + calls.global + calls.fetched).toBe(0);
  });

  it("enforces the per-client limit and the global ceiling, and refuses an unknown caller", async () => {
    expect(
      (
        await handleFreeToolCheck(
          req({ url: "example.test" }),
          deps({ withinClientLimit: async () => false }).d,
        )
      ).status,
    ).toBe(429);
    expect(
      (await handleFreeToolCheck(req({ url: "example.test" }), deps({ clientKey: () => null }).d))
        .status,
    ).toBe(429);
    const busy = await handleFreeToolCheck(
      req({ url: "example.test" }),
      deps({ withinGlobalLimit: async () => false }).d,
    );
    expect(busy.status).toBe(503);
    expect(await busy.json()).toEqual({ code: "busy" });
  });

  it("answers unavailable when the crawler identity is not configured", async () => {
    const r = await handleFreeToolCheck(
      req({ url: "example.test" }),
      deps({ fetcher: () => null }).d,
    );
    expect(r.status).toBe(503);
    expect(await r.json()).toEqual({ code: "unavailable" });
  });

  it("runs the check, stores it, and answers even when storing fails", async () => {
    const a = deps();
    const r = await handleFreeToolCheck(req({ url: "example.test" }), a.d);
    expect(r.status).toBe(200);
    expect(a.calls.stored).toBe(1);
    const b = deps({
      store: async () => {
        throw new Error("db");
      },
    });
    expect((await handleFreeToolCheck(req({ url: "example.test" }), b.d)).status).toBe(200);
  });

  it("maps an unreachable target to 422 without detail", async () => {
    const { d } = deps({
      fetcher: () => async () => {
        throw new Error("secret detail 10.0.0.1");
      },
    });
    const r = await handleFreeToolCheck(req({ url: "example.test" }), d);
    expect(r.status).toBe(422);
    expect(JSON.stringify(await r.json())).not.toContain("10.0.0.1");
  });
});
