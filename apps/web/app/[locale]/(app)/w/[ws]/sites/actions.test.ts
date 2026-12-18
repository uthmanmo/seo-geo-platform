// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runCheckAction } from "./actions";

const boundary = vi.hoisted(() => ({
  safeFetch: vi.fn(),
  resolveTxt: vi.fn(),
  getSite: vi.fn(),
  getVerification: vi.fn(),
  recordVerification: vi.fn(),
  withMember: vi.fn(),
  withinLimit: vi.fn(),
  pool: { name: "fixture pool" },
  client: { name: "fixture client" },
}));

vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("../../../../../../lib/workspace-context", () => ({
  getWorkspaceContext: () => Promise.resolve({ userId: "fixture-user", workspaceId: "fixture-ws" }),
}));
vi.mock("../../../../../../lib/rate-limits", () => ({
  RULES: { siteCheck: "fixture-check-limit" },
  withinLimit: boundary.withinLimit,
}));
vi.mock("../../../../../../lib/db-pool", () => ({ getPool: () => boundary.pool }));
vi.mock("@seo-geo/credits", () => ({ readWorkspacePlan: vi.fn() }));
vi.mock("@seo-geo/tenancy", async (load) => ({
  ...(await load<typeof import("@seo-geo/tenancy")>()),
  withMember: boundary.withMember,
}));
vi.mock("@seo-geo/db/sites", () => ({
  getSite: boundary.getSite,
  getVerification: boundary.getVerification,
  recordVerification: boundary.recordVerification,
}));
vi.mock("@seo-geo/core/net", () => ({ safeFetch: boundary.safeFetch }));
vi.mock("node:dns/promises", () => ({ resolveTxt: boundary.resolveTxt }));

const siteId = "11111111-1111-4111-8111-111111111111";
const verificationId = "22222222-2222-4222-8222-222222222222";
const page = `/en/w/demo/sites/${siteId}`;
const domain = "example-shop.test";
const token = "A".repeat(43);
const tag = (value: string) => `<meta name="rasad-site-verification" content="${value}">`;

function check(id = verificationId) {
  const form = new FormData();
  form.set("verificationId", id);
  return runCheckAction("en", "demo", siteId, form);
}

function setPending(method: "meta_tag" | "html_file"): void {
  boundary.getVerification.mockResolvedValue({
    siteId,
    status: "pending",
    method,
    token,
    expiresAt: new Date(Date.now() + 60_000),
  });
}

beforeEach(() => {
  vi.resetAllMocks();
  boundary.withinLimit.mockResolvedValue(true);
  boundary.withMember.mockImplementation(
    (
      _pool: unknown,
      _user: unknown,
      _ws: unknown,
      _role: unknown,
      run: (client: typeof boundary.client) => Promise<unknown>,
    ) => run(boundary.client),
  );
  setPending("meta_tag");
  boundary.getSite.mockResolvedValue({ domain, status: "pending" });
  boundary.recordVerification.mockImplementation(
    (_client: unknown, data: { outcome: { ok: boolean } }) =>
      Promise.resolve(data.outcome.ok ? "verified" : "failed"),
  );
});

describe("Check action for the meta-tag ownership method", () => {
  it.each([
    { name: "an absent tag", markup: "", code: "not_found" },
    { name: "a wrong tag", markup: tag("B".repeat(43)), code: "mismatch" },
    { name: "the exact tag", markup: tag(token), code: null },
  ])("records the outcome and redirects for $name", async ({ markup, code }) => {
    const url = `https://${domain}/`;
    boundary.safeFetch.mockResolvedValue({
      status: 200,
      url,
      body: Buffer.from(`<html><head>${markup}</head><body></body></html>`),
    });
    const query = code === null ? "result=verified" : `result=failed&code=${code}`;
    await expect(check()).rejects.toThrow(`REDIRECT ${page}?${query}`);

    expect(boundary.withinLimit).toHaveBeenCalledExactlyOnceWith(
      "fixture-check-limit",
      "fixture-user",
    );
    expect(boundary.withMember).toHaveBeenCalledTimes(2);
    for (const call of boundary.withMember.mock.calls) {
      expect(call.slice(0, 4)).toEqual([boundary.pool, "fixture-user", "fixture-ws", "admin"]);
    }
    expect(boundary.getVerification).toHaveBeenCalledExactlyOnceWith(
      boundary.client,
      "fixture-ws",
      verificationId,
    );
    expect(boundary.getSite).toHaveBeenCalledExactlyOnceWith(boundary.client, "fixture-ws", siteId);
    expect(boundary.safeFetch).toHaveBeenCalledExactlyOnceWith(url, {
      maxBytes: 512 * 1024,
      timeoutMs: 10_000,
    });
    expect(boundary.resolveTxt).not.toHaveBeenCalled();
    expect(boundary.recordVerification).toHaveBeenCalledExactlyOnceWith(boundary.client, {
      verificationId,
      now: expect.any(Date) as unknown,
      outcome: code === null ? { ok: true } : { ok: false, code },
    });
  });

  it("only checks a pending challenge scoped to the displayed active site", async () => {
    boundary.getVerification.mockResolvedValueOnce({
      status: "pending",
      siteId: "different-fixture-site",
    });
    await expect(check()).rejects.toThrow(`REDIRECT ${page}?error=generic`);
    expect(boundary.getSite).not.toHaveBeenCalled();
    boundary.getSite.mockResolvedValueOnce({ domain, status: "archived" });
    await expect(check()).rejects.toThrow(`REDIRECT ${page}?error=generic`);
    expect(boundary.safeFetch).not.toHaveBeenCalled();
    expect(boundary.resolveTxt).not.toHaveBeenCalled();
    expect(boundary.recordVerification).not.toHaveBeenCalled();
  });

  it("does not recheck or change a finalized challenge", async () => {
    boundary.getVerification.mockResolvedValue({ status: "failed" });
    await expect(check()).rejects.toThrow(`REDIRECT ${page}?error=generic`);
    expect(boundary.safeFetch).not.toHaveBeenCalled();
    expect(boundary.resolveTxt).not.toHaveBeenCalled();
    expect(boundary.recordVerification).not.toHaveBeenCalled();
  });
});

describe("Check action for the file ownership method", () => {
  it.each([
    { name: "a missing file", status: 404, body: "", code: "not_found" },
    { name: "a wrong proof", status: 200, body: "rasad-site-verification=wrong", code: "mismatch" },
    {
      name: "the exact proof",
      status: 200,
      body: `rasad-site-verification=${token}\n`,
      code: null,
    },
  ])("records the outcome and redirects for $name", async ({ status, body, code }) => {
    setPending("html_file");
    const url = `https://${domain}/.well-known/rasad-site-verification.txt`;
    boundary.safeFetch.mockResolvedValue({ status, url, body: Buffer.from(body) });
    const query = code === null ? "result=verified" : `result=failed&code=${code}`;
    await expect(check()).rejects.toThrow(`REDIRECT ${page}?${query}`);

    expect(boundary.safeFetch).toHaveBeenCalledExactlyOnceWith(url, {
      maxBytes: 512 * 1024,
      timeoutMs: 10_000,
    });
    expect(boundary.resolveTxt).not.toHaveBeenCalled();
    expect(boundary.recordVerification).toHaveBeenCalledExactlyOnceWith(boundary.client, {
      verificationId,
      now: expect.any(Date) as unknown,
      outcome: code === null ? { ok: true } : { ok: false, code },
    });
  });
});
