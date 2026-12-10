import { describe, expect, it } from "vitest";
import {
  propertyChoices,
  selectProperty,
  disconnectProperty,
} from "./google-property-selection.ts";

const site = { workspaceId: "w1", siteId: "s1", origin: "https://example.test", verified: true };
const gsc = { provider: "gsc", property: "sc-domain:example.test", label: "Domain" } as const;
const ga4 = { provider: "ga4", property: "properties/123", label: "Analytics" } as const;
const request = {
  workspaceId: site.workspaceId,
  siteId: site.siteId,
  provider: "gsc",
  revision: 0,
} as const;
const inventory = {
  ...site,
  provider: "gsc",
  origin: site.origin,
  revision: 0,
  expiresAt: 1001,
  entries: [gsc],
} as const;

describe("Google property selection fixture contract", () => {
  it("filters GSC results to exact domain or root origin and never a different site", () => {
    const entries = [
      gsc,
      { ...gsc, property: "https://example.test/" },
      { ...gsc, property: "https://example.test/shop/" },
      { ...gsc, property: "sc-domain:other.test" },
      { ...gsc, property: "http://example.test/" },
      ga4,
    ];
    expect(propertyChoices(site, "gsc", entries)).toEqual(entries.slice(0, 2));
    expect(propertyChoices({ ...site, verified: false }, "gsc", entries)).toEqual([]);
  });

  it("requires explicit confirmation of the GA4 host filter and never accepts non-inventory IDs", () => {
    const scope = { ...request, provider: "ga4" } as const;
    const current = { ...inventory, provider: "ga4", entries: [ga4] } as const;
    expect(() => selectProperty(site, scope, current, "properties/999", 1000, site.origin)).toThrow(
      "unavailable_property",
    );
    expect(() => selectProperty(site, scope, current, ga4.property, 1000)).toThrow(
      "host_confirmation_required",
    );
    expect(selectProperty(site, scope, current, ga4.property, 1000, site.origin)).toEqual({
      ...scope,
      origin: site.origin,
      revision: 1,
      status: "connected",
      property: ga4.property,
      hostFilter: "example.test",
    });
  });

  it("rejects stale or substituted workspace, site, provider, or origin inventory", () => {
    for (const bad of [
      { ...inventory, workspaceId: "w2" },
      { ...inventory, siteId: "s2" },
      { ...inventory, provider: "ga4" } as const,
      { ...inventory, origin: "https://other.test" },
      { ...inventory, revision: 1 },
      { ...inventory, expiresAt: 1000 },
    ]) {
      expect(() => selectProperty(site, request, bad, gsc.property, 1000)).toThrow(
        "invalid_inventory",
      );
    }
  });

  it("disconnects by marking status and bumping revision, retaining the selected identity for audit", () => {
    const choice = selectProperty(site, request, inventory, gsc.property, 1000);
    expect(disconnectProperty(choice, 1)).toEqual({
      ...choice,
      revision: 2,
      status: "disconnected",
    });
    expect(() => disconnectProperty(choice, 0)).toThrow("stale_revision");
    const next = { ...request, revision: 2 };
    expect(() => selectProperty(site, next, inventory, gsc.property, 1000)).toThrow(
      "invalid_inventory",
    );
  });
});
