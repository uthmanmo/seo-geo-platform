import { createKeyring } from "@seo-geo/core/crypto";
import { describe, expect, it, vi } from "vitest";
import { createGoogleSelectionService } from "./google-selection-service.ts";
import { createSelectedGrantCodec } from "./google-selected-grant.ts";

const binding = {
  workspaceId: "w",
  siteId: "s",
  actorId: "a",
  sessionId: "session",
  provider: "gsc",
} as const;
const site = { workspaceId: "w", siteId: "s", origin: "https://example.test", verified: true };
const property = "sc-domain:example.test";
const grant = { accessToken: "fiction-access", refreshToken: "fiction-refresh" };
const callback = { state: "fixture-state", code: "fixture-code" };

function fixture(enabled: boolean | "default" = true) {
  const keyring = createKeyring({ current: Buffer.alloc(32, 21).toString("base64") });
  type Dependencies = Parameters<typeof createGoogleSelectionService>[0];
  const resolveContext = vi
    .fn<Dependencies["resolveContext"]>()
    .mockResolvedValue({ site, revision: 0 });
  const finish = vi
    .fn<Dependencies["oauth"]["finish"]>()
    .mockResolvedValue("sealed-callback-grant");
  const readForProvider = vi
    .fn<Dependencies["oauth"]["readForProvider"]>()
    .mockResolvedValue(grant);
  const listProperties = vi
    .fn<Dependencies["listProperties"]>()
    .mockResolvedValue([
      { provider: "gsc", property, label: "Example" } as const,
      { provider: "gsc", property: "sc-domain:other.test", label: "Other" } as const,
    ]);
  type Draft = Parameters<Parameters<typeof createGoogleSelectionService>[0]["drafts"]["save"]>[1];
  const drafts = new Map<string, Draft>();
  const save = vi.fn((id: string, draft: Draft) => {
    drafts.set(id, draft);
    return Promise.resolve();
  });
  const load = vi.fn((id: string) => Promise.resolve(drafts.get(id) ?? null));
  const commit = vi.fn<Parameters<typeof createGoogleSelectionService>[0]["commit"]>();
  commit.mockResolvedValueOnce(1).mockResolvedValue(null);
  let now = 1000;
  const service = createGoogleSelectionService({
    keyring,
    resolveContext,
    oauth: { finish, readForProvider },
    listProperties,
    ...(enabled === "default" ? {} : { enabled: () => enabled }),
    drafts: { save, load },
    commit,
    now: () => now,
  });
  return {
    service,
    keyring,
    resolveContext,
    finish,
    readForProvider,
    listProperties,
    drafts,
    commit,
    load,
    setTime: (value: number) => {
      now = value;
    },
  };
}

describe("offline Google callback and selection composition", () => {
  it("returns only eligible choices and an opaque handle; seals the exact grant on selection", async () => {
    const f = fixture();
    const result = await f.service.prepare(binding, callback);
    expect(Object.keys(result).sort()).toEqual(["choices", "handle"]);
    expect(result.handle).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect({ choices: result.choices }).toEqual({
      choices: [{ provider: "gsc", property, label: "Example" }],
    });
    expect(f.listProperties).toHaveBeenCalledWith(binding.provider, grant);
    expect(f.readForProvider).toHaveBeenCalledWith(binding, "sealed-callback-grant");
    await expect(f.service.select(binding, { handle: result.handle, property })).resolves.toEqual({
      revision: 1,
    });
    const call = f.commit.mock.calls[0];
    if (!call) throw new Error("missing commit");
    const [stored, expected, actor, ciphertext, session, expiry] = call;
    expect([session, expiry]).toEqual([binding.sessionId, 301000]);
    expect([expected, actor]).toEqual([0, binding.actorId]);
    expect(stored).toMatchObject({ property, origin: site.origin, revision: 1 });
    expect(createSelectedGrantCodec(f.keyring).open(stored, ciphertext)).toEqual(grant);
    await expect(f.service.select(binding, { handle: result.handle, property })).rejects.toThrow(
      "stale_revision",
    );
  });
  it("refuses before reading drafts or performing OAuth when flags are disabled", async () => {
    const f = fixture("default");
    await expect(f.service.prepare(binding, callback)).rejects.toThrow("disabled");
    await expect(f.service.select(binding, { handle: "unknown", property })).rejects.toThrow(
      "disabled",
    );
    for (const call of [f.resolveContext, f.finish, f.load, f.commit])
      expect(call).not.toHaveBeenCalled();
  });
  it("rejects a wrong session, wrong grant, expiry, unverified site, stale revision and ineligible choice", async () => {
    const f = fixture();
    const { handle } = await f.service.prepare(binding, callback);
    const selection = { handle, property };
    const draft = f.drafts.get(handle);
    if (!draft) throw new Error("missing draft");
    await expect(f.service.select({ ...binding, sessionId: "other" }, selection)).rejects.toThrow(
      "invalid_selection_ticket",
    );
    f.drafts.set(handle, { ...draft, encryptedGrant: "substituted" });
    await expect(f.service.select(binding, selection)).rejects.toThrow("invalid_selection_ticket");
    f.drafts.set(handle, draft);
    f.setTime(301000);
    await expect(f.service.select(binding, selection)).rejects.toThrow("invalid_selection_ticket");
    f.setTime(1000);
    f.resolveContext.mockResolvedValueOnce({ site: { ...site, verified: false }, revision: 0 });
    await expect(f.service.select(binding, selection)).rejects.toThrow("forbidden");
    f.resolveContext.mockResolvedValueOnce({ site, revision: 1 });
    await expect(f.service.select(binding, selection)).rejects.toThrow("invalid_selection_ticket");
    await expect(
      f.service.select(binding, { handle, property: "sc-domain:other.test" }),
    ).rejects.toThrow("unavailable_property");
    expect(f.commit).not.toHaveBeenCalled();
  });
  it("requires current manager access at commit and an exact host confirmation for GA4", async () => {
    const f = fixture();
    const ga = { ...binding, provider: "ga4" } as const;
    const property = "properties/123";
    f.listProperties.mockResolvedValueOnce([{ provider: "ga4", property, label: "Example GA4" }]);
    const { handle } = await f.service.prepare(ga, callback);
    await expect(
      f.service.select(ga, { handle, property, confirmedOrigin: "https://other.test" }),
    ).rejects.toThrow("host_confirmation_required");
    f.resolveContext.mockResolvedValueOnce({ site, revision: 0 }).mockResolvedValueOnce(null);
    await expect(
      f.service.select(ga, { handle, property, confirmedOrigin: site.origin }),
    ).rejects.toThrow("forbidden");
    expect(f.commit).not.toHaveBeenCalled();
    await expect(
      f.service.select(ga, { handle, property, confirmedOrigin: site.origin }),
    ).resolves.toEqual({ revision: 1 });
  });
  it("won't issue a handle if the connection revision changes during inventory read", async () => {
    const f = fixture();
    f.resolveContext
      .mockResolvedValueOnce({ site, revision: 0 })
      .mockResolvedValueOnce({ site, revision: 1 });
    await expect(f.service.prepare(binding, callback)).rejects.toThrow("stale_revision");
    expect(f.drafts.size).toBe(0);
  });
});
