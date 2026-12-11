import { describe, expect, it } from "vitest";
import { validateGoogleReportCandidate as validate } from "./google-report-read.ts";

type Batch = Parameters<typeof validate>[1];
const fixture = (provider: "ga4" | "gsc") => {
  const current = {
    workspaceId: "tenant",
    siteId: "site",
    provider,
    status: "connected",
    revision: 2,
    property: provider === "gsc" ? "sc-domain:example.test" : "properties/123",
    verifiedHost: "example.test",
    origin: "https://example.test",
  } as const;
  const row = { day: "2026-11-02", timezone: "UTC", quality: "complete" } as const;
  const batch: Batch = {
    ...current,
    from: "2026-11-01",
    through: "2026-11-02",
    timezone: "UTC",
    filter:
      provider === "gsc"
        ? { kind: "gsc_origin_page_prefix", value: "https://example.test/" }
        : { kind: "ga4_exact_organic_host", value: "example.test" },
    rows: [
      provider === "gsc" ? { ...row, clicks: 0 } : { ...row, sessions: null, keyEvents: 0.25 },
    ],
  };
  return { current, batch, row };
};
describe("synthetic Google report candidates", () => {
  it("preserves nullable metrics and only returns clean aggregate fields", () => {
    const gsc = fixture("gsc");
    const result = validate(gsc.current, gsc.batch);
    expect(result).toMatchObject({
      status: "candidate",
      quality: "partial",
      rows: [{ day: gsc.row.day, quality: "complete", clicks: 0 }],
    });
    const ga4 = fixture("ga4");
    expect(validate(ga4.current, ga4.batch)).toMatchObject({
      status: "candidate",
      rows: [{ day: ga4.row.day, quality: "complete", sessions: null, keyEvents: 0.25 }],
    });
  });
  it("rejects stale revision, switched scopes, mismatched filters and invalid bounds", () => {
    const { current, batch } = fixture("gsc");
    for (const invalid of [
      { revision: 1 },
      { workspaceId: "another" },
      { siteId: "another" },
      { property: "sc-domain:other.test" },
      { filter: { ...batch.filter, value: "https://other.test/" } },
      { from: "2026-02-30" },
      { through: "2026-12-02" },
    ])
      expect(validate(current, { ...batch, ...invalid })).toEqual({ status: "invalid_candidate" });
    expect(validate({ ...current, status: "disconnected" }, batch)).toEqual({
      status: "invalid_candidate",
    });
  });
  it("rejects mixed timezones, duplicate days, wrong metrics and non-finite data", () => {
    const { current, batch, row } = fixture("ga4");
    for (const rows of [
      [{ ...row, sessions: 1, keyEvents: 0, timezone: "Asia/Riyadh" }],
      [{ ...row, clicks: 0 }],
      [{ ...row, sessions: 1, keyEvents: Infinity }],
      [{ ...row, sessions: 1.5, keyEvents: 1 }],
      [...batch.rows, ...batch.rows],
    ])
      expect(validate(current, { ...batch, rows })).toEqual({ status: "invalid_candidate" });
    expect(validate(current, { ...batch, timezone: "Not/A_Zone" })).toEqual({
      status: "invalid_candidate",
    });
  });
});
