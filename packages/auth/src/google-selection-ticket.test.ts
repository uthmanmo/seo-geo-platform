import { createKeyring } from "@seo-geo/core/crypto";
import { describe, expect, it } from "vitest";
import { createGoogleSelectionTicket } from "./google-selection-ticket.ts";

const ring = createKeyring({ current: Buffer.alloc(32, 9).toString("base64") });
const binding = {
  workspaceId: "w",
  siteId: "s",
  actorId: "a",
  sessionId: "session",
  provider: "gsc",
  origin: "https://example.test",
  revision: 0,
} as const;
const entries = [
  { provider: "gsc", property: "sc-domain:example.test", label: "Example" },
] as const;
const codec = createGoogleSelectionTicket(ring);

describe("Google offline selection ticket", () => {
  it("seals a trusted inventory to the exact grant and manager session", () => {
    const ticket = codec.issue(binding, "fixture-grant", entries, 1000);
    expect(ticket).not.toContain("sc-domain:example.test");
    expect(codec.open(binding, "fixture-grant", ticket, 1001).entries).toEqual(entries);
    for (const changes of [
      { actorId: "other" },
      { sessionId: "different" },
      { workspaceId: "other" },
      { siteId: "other" },
      { provider: "ga4" } as const,
      { origin: "https://other.test" },
      { revision: 1 },
    ]) {
      expect(() => codec.open({ ...binding, ...changes }, "fixture-grant", ticket, 1001)).toThrow(
        "invalid_selection_ticket",
      );
    }
    expect(() => codec.open(binding, "different-grant", ticket, 1001)).toThrow(
      "invalid_selection_ticket",
    );
  });
  it("rejects expired, tampered, or invalid-clock tickets", () => {
    const ticket = codec.issue(binding, "fixture-grant", entries, 1000);
    for (const time of [999, 301000, Number.NaN]) {
      expect(() => codec.open(binding, "fixture-grant", ticket, time)).toThrow(
        "invalid_selection_ticket",
      );
    }
    expect(() => codec.open(binding, "fixture-grant", ticket + "!", 1001)).toThrow(
      "invalid_selection_ticket",
    );
  });
});
