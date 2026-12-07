// @vitest-environment node
import { describe, expect, it, vi } from "vitest";

vi.mock("../../../../lib/settings-data", () => ({
  readSessionToken: () => Promise.resolve(undefined),
}));
vi.mock("../../../../lib/auth-service", () => ({
  getAuthServer: () => {
    throw new Error("must not be reached before the origin and session checks");
  },
}));

vi.mock("../../../../lib/logger", () => ({
  logger: { info: () => undefined, error: () => undefined },
}));
vi.mock("../../../../lib/db-pool", () => ({ getPool: () => ({}) }));
vi.mock("@seo-geo/core", () => ({
  loadEnv: () => ({ APP_URL: "https://rasad.example.test" }),
}));

function post(origin: string | null, fields: Record<string, string>): Request {
  const body = new URLSearchParams(fields);
  return new Request("https://rasad.example.test/api/account/export", {
    method: "POST",
    headers: origin === null ? {} : { origin },
    body,
  });
}

describe("POST /api/account/export refusals", () => {
  it("refuses a missing or foreign Origin with 403 and no cache", async () => {
    const { POST } = await import("./route");
    for (const origin of [null, "https://evil.example.test", "http://rasad.example.test"]) {
      const res = await POST(post(origin, { ws: "w1", lang: "en", password: "x" }));
      expect(res.status).toBe(403);
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("refuses a bad workspace slug without redirecting anywhere", async () => {
    const { POST } = await import("./route");
    const res = await POST(
      post("https://rasad.example.test", { ws: "../x?y=//evil", lang: "en", password: "x" }),
    );
    expect(res.status).toBe(400);
    expect(res.headers.get("location")).toBeNull();
  });
});
