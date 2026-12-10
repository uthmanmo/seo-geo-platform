import { createKeyring } from "@seo-geo/core/crypto";
import { describe, expect, it } from "vitest";
import { createSelectedGrantCodec } from "./google-selected-grant.ts";

const ring = createKeyring({ current: Buffer.alloc(32, 8).toString("base64") });
const codec = createSelectedGrantCodec(ring);
const binding = {
  workspaceId: "w",
  siteId: "s",
  provider: "ga4",
  property: "properties/11",
  origin: "https://example.test",
  hostFilter: "example.test",
  revision: 1,
  status: "connected",
} as const;
const grant = { accessToken: "fixture-access", refreshToken: "fixture-refresh" };

describe("selected Google grant", () => {
  it("seals to an exact property and revision", () => {
    const sealed = codec.seal(binding, grant);
    expect(sealed).not.toContain(grant.refreshToken);
    expect(codec.open(binding, sealed)).toEqual(grant);
    for (const changed of [
      { workspaceId: "other" },
      { siteId: "other" },
      { property: "properties/12" },
      { provider: "gsc" } as const,
      { revision: 2 },
      { origin: "http://example.test" },
      { hostFilter: "other.test" },
    ]) {
      expect(() => codec.open({ ...binding, ...changed }, sealed)).toThrow(
        "selected_grant_unavailable",
      );
    }
  });

  it("refuses to seal or open a disconnected row", () => {
    const sealed = codec.seal(binding, grant);
    const disconnected = { ...binding, status: "disconnected" } as const;
    expect(() => codec.open(disconnected, sealed)).toThrow("selected_grant_unavailable");
    expect(() => codec.seal(disconnected, grant)).toThrow("selected_grant_unavailable");
  });
});
