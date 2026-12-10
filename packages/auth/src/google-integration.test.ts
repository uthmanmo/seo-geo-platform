import { createKeyring } from "@seo-geo/core/crypto";
import { isFlagEnabled } from "@seo-geo/core/flags";
import { describe, expect, it, vi } from "vitest";
import { createGoogleIntegrationContract, type PendingConnection } from "./google-integration.ts";

const base = { workspaceId: "w1", siteId: "s1", actorId: "a1", sessionId: "session1" };
const tokens = { accessToken: "fixture-access", refreshToken: "fixture-refresh" };

function fixture(enabled: boolean | "default" = true) {
  const rows = new Map<string, PendingConnection>();
  const save = vi.fn((item: PendingConnection) => {
    rows.set(item.state, item);
    return Promise.resolve();
  });
  const consume = vi.fn((state: string, expected: PendingConnection["binding"], now: number) => {
    const row = rows.get(state);
    if (
      row === undefined ||
      row.expiresAt <= now ||
      JSON.stringify(row.binding) !== JSON.stringify(expected)
    ) {
      return Promise.resolve(null);
    }
    rows.delete(state);
    return Promise.resolve(row);
  });
  const authorize = vi.fn(() => Promise.resolve(true));
  const exchange = vi.fn(() =>
    Promise.resolve({ ...tokens, scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] }),
  );
  const connection = createGoogleIntegrationContract({
    keyring: createKeyring({ current: Buffer.alloc(32, 5).toString("base64") }),
    ...(enabled === "default" ? {} : { enabled: () => enabled }),
    store: { save, consume },
    authorize,
    provider: { exchange },
    redirectUri: "https://example.test/integrations/google/callback",
    now: () => 1000,
  });
  return { connection, authorize, exchange, save, consume };
}

describe("offline Google integration contract", () => {
  it("ships disabled and refuses before permission, storage or provider work", async () => {
    const f = fixture("default");
    expect(isFlagEnabled("gscConnect")).toBe(false);
    expect(isFlagEnabled("ga4Connect")).toBe(false);
    await expect(f.connection.begin({ ...base, provider: "gsc" })).rejects.toThrow("disabled");
    expect(f.authorize).not.toHaveBeenCalled();
    expect(f.save).not.toHaveBeenCalled();
    expect(f.exchange).not.toHaveBeenCalled();
  });

  it("returns an opaque state and PKCE challenge but never returns a verifier or tokens", async () => {
    const f = fixture();
    const binding = { ...base, provider: "gsc" } as const;
    const ticket = await f.connection.begin(binding);
    expect(Object.keys(ticket).sort()).toEqual(["codeChallenge", "redirectUri", "scope", "state"]);
    expect(ticket.scope).toBe("https://www.googleapis.com/auth/webmasters.readonly");
    const response = await f.connection.finish(binding, {
      state: ticket.state,
      code: "fixture-code",
    });
    expect(response).toMatch(/^enc:v1:/);
    expect(response).not.toContain("fixture-access");
    await expect(
      f.connection.finish(binding, { state: ticket.state, code: "fixture-code" }),
    ).rejects.toThrow("invalid_state");
    expect(f.exchange).toHaveBeenCalledTimes(1);
    await expect(f.connection.readForProvider(binding, response)).resolves.toEqual(tokens);
    await expect(
      f.connection.readForProvider({ ...binding, siteId: "s2" }, response),
    ).rejects.toThrow();
    await expect(
      f.connection.readForProvider({ ...binding, provider: "ga4" }, response),
    ).rejects.toThrow();
  });

  it("consumes a callback once even when two requests arrive together", async () => {
    const f = fixture();
    const binding = { ...base, provider: "gsc" } as const;
    const ticket = await f.connection.begin(binding);
    const callback = { state: ticket.state, code: "fixture-code" };
    const results = await Promise.allSettled([
      f.connection.finish(binding, callback),
      f.connection.finish(binding, callback),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(f.exchange).toHaveBeenCalledTimes(1);
    const pending = f.save.mock.calls[0]?.[0];
    expect(pending?.state).not.toBe(ticket.state);
    expect(pending?.sealedVerifier).toMatch(/^enc:v1:/);
  });

  it("rejects changed workspace, site, actor, session or provider before exchange", async () => {
    const f = fixture();
    const binding = { ...base, provider: "gsc" } as const;
    const ticket = await f.connection.begin(binding);
    for (const changed of [
      { workspaceId: "w2" },
      { siteId: "s2" },
      { actorId: "a2" },
      { sessionId: "session2" },
    ]) {
      await expect(
        f.connection.finish(
          { ...binding, ...changed },
          { state: ticket.state, code: "fixture-code" },
        ),
      ).rejects.toThrow("invalid_state");
    }
    await expect(
      f.connection.finish(
        { ...binding, provider: "ga4" },
        { state: ticket.state, code: "fixture-code" },
      ),
    ).rejects.toThrow("invalid_state");
    expect(f.exchange).not.toHaveBeenCalled();
  });

  it("rejects expired pending state and permission lost before a response can be saved", async () => {
    const f = fixture();
    const binding = { ...base, provider: "gsc" } as const;
    const ticket = await f.connection.begin(binding);
    const item = f.save.mock.calls[0]?.[0];
    if (item === undefined) throw new Error("missing fixture pending state");
    item.expiresAt = 1000;
    await expect(
      f.connection.finish(binding, { state: ticket.state, code: "fixture-code" }),
    ).rejects.toThrow("invalid_state");
    expect(f.exchange).not.toHaveBeenCalled();
    const second = await f.connection.begin(binding);
    f.authorize.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await expect(
      f.connection.finish(binding, { state: second.state, code: "fixture-code" }),
    ).rejects.toThrow("forbidden");
  });

  it("uses the exact GA4 scope and rejects overbroad, missing or cross-provider grants", async () => {
    const f = fixture();
    const binding = { ...base, provider: "ga4" } as const;
    const ticket = await f.connection.begin(binding);
    expect(ticket.scope).toBe("https://www.googleapis.com/auth/analytics.readonly");
    await expect(
      f.connection.finish(binding, { state: ticket.state, code: "fixture-code" }),
    ).rejects.toThrow("invalid_grant");
    const second = await f.connection.begin(binding);
    f.exchange.mockResolvedValueOnce({
      ...tokens,
      scopes: [ticket.scope, "https://www.googleapis.com/auth/analytics.edit"],
    });
    await expect(
      f.connection.finish(binding, { state: second.state, code: "fixture-code" }),
    ).rejects.toThrow("invalid_grant");
    const third = await f.connection.begin(binding);
    f.exchange.mockResolvedValueOnce({ ...tokens, scopes: [ticket.scope] });
    const encrypted = await f.connection.finish(binding, {
      state: third.state,
      code: "fixture-code",
    });
    await expect(f.connection.readForProvider(binding, encrypted)).resolves.toEqual(tokens);
  });
});
