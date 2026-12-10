import { describe, expect, it, vi } from "vitest";
import { createGoogleIntegrationHttp } from "./google-http.ts";

const origin = "https://rasad.example.test";
const scope = {
  workspaceId: "10000000-0000-4000-8000-000000000001",
  siteId: "10000000-0000-4000-8000-000000000002",
  provider: "gsc",
};
const identity = {
  actorId: "10000000-0000-4000-8000-000000000003",
  sessionId: "10000000-0000-4000-8000-000000000004",
};
const handle = "a".repeat(43);
const state = "b".repeat(43);
const permission = "https://www.googleapis.com/auth/webmasters.readonly";
const property = "sc-domain:example.test";
const redirectUri = `${origin}/callback`;
function fixtures() {
  const beginPayload = {
    state,
    codeChallenge: handle,
    redirectUri,
    scope: permission,
    codeVerifier: "private",
  } as const;
  const begin = vi.fn(() => Promise.resolve(beginPayload));
  const prepare = vi.fn(() =>
    Promise.resolve({
      handle,
      choices: [{ provider: "gsc" as const, property, label: "Fixture", sealedGrant: "private" }],
      encryptedGrant: "private",
    }),
  );
  const select = vi.fn(() => Promise.resolve({ revision: 1, token: "private" }));
  const resolveIdentity = vi.fn((): Promise<typeof identity | null> => Promise.resolve(identity));
  return { begin, prepare, select, resolveIdentity, appOrigin: origin };
}
const post = (body?: string, suppliedOrigin = origin, extras: Record<string, string> = {}) =>
  new Request(`${origin}/connect`, {
    method: "POST",
    headers: { origin: suppliedOrigin, "content-type": "application/json", ...extras },
    ...(body === undefined ? {} : { body }),
  });

describe("unmounted Google integration HTTP boundary", () => {
  it("defaults both provider flags off and never looks up identity on invalid routes", async () => {
    const deps = fixtures();
    const run = createGoogleIntegrationHttp(deps);
    for (const provider of ["gsc", "ga4", "wrong"])
      expect((await run("begin", post(), { ...scope, provider })).status).toBe(404);
    const enabled = createGoogleIntegrationHttp({ ...deps, enabled: () => true });
    expect((await enabled("begin", post(), { ...scope, siteId: "bad" })).status).toBe(404);
    expect((await enabled("other", post(), scope)).status).toBe(404);
    expect(deps.resolveIdentity).not.toHaveBeenCalled();
  });
  it("requires exact POST origin, expected method and trusted identity before service calls", async () => {
    const deps = fixtures();
    const run = createGoogleIntegrationHttp({ ...deps, enabled: () => true });
    expect((await run("begin", new Request(`${origin}/connect`), scope)).status).toBe(405);
    expect((await run("begin", post(undefined, "https://wrong.example.test"), scope)).status).toBe(
      403,
    );
    expect(
      (await run("begin", post(undefined, origin, { "sec-fetch-site": "cross-site" }), scope))
        .status,
    ).toBe(403);
    expect(
      (await run("begin", new Request(`${origin}/connect`, { method: "POST" }), scope)).status,
    ).toBe(403);
    expect(deps.resolveIdentity).not.toHaveBeenCalled();
    deps.resolveIdentity.mockResolvedValueOnce(null);
    expect((await run("begin", post(), scope)).status).toBe(403);
    expect(deps.begin).not.toHaveBeenCalled();
  });
  it("returns only the safe begin and selection fields and checks bounded JSON", async () => {
    const deps = fixtures();
    const run = createGoogleIntegrationHttp({ ...deps, enabled: () => true });
    const begin = await run("begin", post(), scope);
    expect(await begin.json()).toEqual({
      state,
      codeChallenge: handle,
      redirectUri,
      scope: permission,
    });
    expect(begin.headers.get("cache-control")).toBe("no-store");
    expect(deps.begin).toHaveBeenCalledWith({ ...scope, ...identity });
    for (const invalid of [
      JSON.stringify({ handle, property, actorId: identity.actorId }),
      JSON.stringify({ handle, property, confirmedOrigin: null }),
      JSON.stringify({ handle, property: "x".repeat(600) }),
      " ".repeat(4097),
      "broken json",
    ]) {
      expect((await run("select", post(invalid), scope)).status).toBe(400);
    }
    expect(
      (
        await run(
          "select",
          post(JSON.stringify({ handle, property }), origin, { "content-type": "text/plain" }),
          scope,
        )
      ).status,
    ).toBe(400);
    expect(deps.select).not.toHaveBeenCalled();
    const selected = await run("select", post(JSON.stringify({ handle, property })), scope);
    expect(await selected.json()).toEqual({ revision: 1 });
    expect(deps.select).toHaveBeenCalledWith({ ...scope, ...identity }, { handle, property });
  });
  it("permits only a singular OAuth callback pair and never exposes private response fields or error details", async () => {
    const deps = fixtures();
    const run = createGoogleIntegrationHttp({ ...deps, enabled: () => true });
    for (const suffix of [
      `?state=${state}&state=${state}&code=test`,
      `?state=${state}&code=test&code=second`,
      `?code=test`,
      `?state=${state}&code=test&error=denied`,
    ]) {
      expect((await run("callback", new Request(`${redirectUri}${suffix}`), scope)).status).toBe(
        400,
      );
    }
    expect(deps.prepare).not.toHaveBeenCalled();
    const callback = () =>
      new Request(`${redirectUri}?state=${state}&code=test`, {
        headers: { "sec-fetch-site": "cross-site" },
      });
    const reply = await run("callback", callback(), scope);
    expect(reply.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await reply.json()).toEqual({
      handle,
      choices: [{ provider: "gsc", property, label: "Fixture" }],
    });
    expect(deps.prepare).toHaveBeenCalledWith({ ...scope, ...identity }, { state, code: "test" });
    deps.prepare.mockRejectedValueOnce(new Error("private"));
    const failure = await run("callback", callback(), scope);
    expect(failure.status).toBe(409);
    expect(await failure.json()).toEqual({ code: "connection_unavailable" });
  });
});
