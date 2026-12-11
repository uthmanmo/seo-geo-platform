import { describe, expect, it, vi } from "vitest";
import { fulfillGa4ReportFixture as fulfill } from "./google-report-fulfillment.fixture.ts";

const current = {
  workspaceId: "workspace",
  siteId: "site",
  provider: "ga4",
  status: "connected",
  revision: 5,
  verifiedHost: "example.test",
  origin: "https://example.test",
  property: "properties/123",
} as const;
const range = { ...current, from: "2024-02-28", through: "2024-02-29" };
const payload = {
  dimensionHeaders: [{ name: "date" }],
  metricHeaders: [{ name: "sessions" }, { name: "keyEvents" }],
  rowCount: 1,
  metadata: { timeZone: "Asia/Riyadh", subjectToThresholding: true },
  rows: [
    { dimensionValues: [{ value: "20240229" }], metricValues: [{ value: "0" }, { value: "1.25" }] },
  ],
};
const read = () => Promise.resolve(payload);

describe("GA4 offline report fulfillment", () => {
  it("binds exact request and returns a sanitized, revision-scoped candidate", async () => {
    const spy = vi.fn<Parameters<typeof fulfill>[0]["read"]>(read);
    expect(
      await fulfill({ current: () => Promise.resolve(current), read: spy }, range),
    ).toMatchObject({
      status: "validated",
      flags: ["thresholded", "missing_days"],
      candidate: {
        workspaceId: "workspace",
        siteId: "site",
        revision: 5,
        property: "properties/123",
        timezone: "Asia/Riyadh",
        filter: { kind: "ga4_exact_organic_host", value: "example.test" },
        rows: [{ day: "2024-02-29", sessions: 0, keyEvents: 1.25, quality: "partial" }],
      },
    });
    expect(spy).toHaveBeenCalledTimes(1);
    const sent = spy.mock.calls[0]?.[0];
    expect(sent?.property).toBe("properties/123");
    expect(sent?.body.dimensionFilter.andGroup.expressions).toEqual([
      {
        filter: {
          fieldName: "hostName",
          stringFilter: { matchType: "EXACT", value: "example.test", caseSensitive: true },
        },
      },
      {
        filter: {
          fieldName: "sessionDefaultChannelGroup",
          stringFilter: { matchType: "EXACT", value: "Organic Search", caseSensitive: true },
        },
      },
    ]);
  });
  it("does not obtain data for an unusable or off-tenant connection or invalid range", async () => {
    const spy = vi.fn(read);
    expect(
      await fulfill(
        { current: () => Promise.resolve({ ...current, workspaceId: "another" }), read: spy },
        range,
      ),
    ).toEqual({ status: "unavailable" });
    expect(
      await fulfill(
        { current: () => Promise.resolve(current), read: spy },
        { ...range, through: "2024-02-30" },
      ),
    ).toEqual({ status: "unsupported" });
    expect(spy).not.toHaveBeenCalled();
  });
  it.each([
    { status: "disconnected" },
    { revision: 6 },
    { property: "properties/124" },
    { verifiedHost: "other.test" },
    { origin: "https://other.test" },
    { siteId: "other" },
    { workspaceId: "other" },
    { provider: "gsc" },
  ] as const)("rejects a late response after binding change %j", async (change) => {
    const lookup = vi
      .fn<Parameters<typeof fulfill>[0]["current"]>()
      .mockResolvedValueOnce(current)
      .mockResolvedValueOnce({ ...current, ...change });
    expect(await fulfill({ current: lookup, read }, range)).toEqual({ status: "unavailable" });
  });
  it("does not expose raw provider errors or produce a candidate for empty or malformed responses", async () => {
    const base = { current: () => Promise.resolve(current) };
    expect(
      await fulfill(
        { ...base, read: () => Promise.reject(new Error("private fixture error")) },
        range,
      ),
    ).toEqual({ status: "unavailable" });
    expect(
      await fulfill(
        { ...base, read: () => Promise.resolve({ private: "provider content" }) },
        range,
      ),
    ).toEqual({ status: "unsupported" });
    expect(
      await fulfill(
        { ...base, read: () => Promise.resolve({ ...payload, rowCount: 0, rows: [] }) },
        range,
      ),
    ).toEqual({ status: "no_data", flags: ["thresholded", "missing_days"] });
  });
});
