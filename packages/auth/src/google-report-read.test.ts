import { describe, expect, it, vi } from "vitest";
import { createGoogleReportReader } from "./google-report-read.ts";

type Dependencies = Parameters<typeof createGoogleReportReader>[0];
const gsc = { workspaceId: "workspace-fixture", siteId: "site-fixture", provider: "gsc" } as const;
const ga4 = { ...gsc, provider: "ga4" } as const;
const window = { from: "2026-11-01", through: "2026-11-30" };
const host = "example.test";
function fixture(provider: "gsc" | "ga4" = "gsc", enabled = true) {
  const scope = provider === "gsc" ? gsc : ga4;
  const record = {
    ...scope,
    status: "connected" as const,
    revision: 3,
    property: provider === "gsc" ? `sc-domain:${host}` : "properties/123",
    verifiedHost: host,
    origin: `https://${host}`,
  };
  const current = vi.fn<Dependencies["current"]>().mockResolvedValue(record);
  const read = vi.fn<Dependencies["read"]>().mockImplementation((_scope, query, revision) =>
    Promise.resolve({
      ...query,
      revision,
      timezone: "Asia/Riyadh",
      quality: "partial",
      rows: [
        { day: window.from, primary: 0, keyEvents: null },
        {
          day: window.through,
          primary: null,
          keyEvents: provider === "ga4" ? 0.25 : null,
          extra: "private",
        },
      ],
      extra: "private",
    }),
  );
  return {
    scope,
    record,
    current,
    read,
    run: createGoogleReportReader({ current, read, ...(enabled ? { enabled: () => true } : {}) }),
  };
}
describe("Google saved report boundary", () => {
  it("checks flags before touching auth or data and only accepts bounded real dates", async () => {
    const dark = fixture("gsc", false);
    expect(await dark.run(gsc, window)).toEqual({ status: "disabled" });
    expect(await dark.run(ga4, window)).toEqual({ status: "disabled" });
    expect(dark.current).not.toHaveBeenCalled();
    const open = fixture();
    for (const bad of [
      { from: "2026-02-30", through: "2026-03-05" },
      { from: "2026-11-30", through: "2026-11-01" },
      { from: "2026-11-01", through: "2026-12-02" },
    ])
      expect(await open.run(gsc, bad)).toEqual({ status: "invalid_window" });
    expect(open.current).not.toHaveBeenCalled();
  });
  it("keeps GSC clicks and GA4 sessions separate, with exact verified-site filters", async () => {
    const search = fixture();
    const searchReport = await search.run(gsc, window);
    expect(search.read).toHaveBeenCalledWith(
      gsc,
      {
        ...window,
        provider: "gsc",
        property: `sc-domain:${host}`,
        filter: { kind: "gsc_origin_page_prefix", value: `https://${host}/` },
      },
      3,
    );
    expect(searchReport).toEqual({
      status: "available",
      provider: "gsc",
      timezone: "Asia/Riyadh",
      quality: "partial",
      rows: [
        { day: window.from, clicks: 0 },
        { day: window.through, clicks: null },
      ],
    });
    const analytics = fixture("ga4");
    expect(await analytics.run(ga4, window)).toEqual({
      status: "available",
      provider: "ga4",
      timezone: "Asia/Riyadh",
      quality: "partial",
      rows: [
        { day: window.from, sessions: 0, keyEvents: null },
        { day: window.through, sessions: null, keyEvents: 0.25 },
      ],
    });
    expect(analytics.read).toHaveBeenCalledWith(
      ga4,
      {
        ...window,
        provider: "ga4",
        property: "properties/123",
        filter: { kind: "ga4_exact_organic_host", value: host },
      },
      3,
    );
  });
  it("does not release late, unscoped, or invalid results and does not invent zeros", async () => {
    const f = fixture();
    f.current.mockResolvedValueOnce({ ...f.record, workspaceId: "other" });
    expect(await f.run(gsc, window)).toEqual({ status: "unavailable" });
    f.current.mockResolvedValueOnce({ ...f.record, status: "disconnected" });
    expect(await f.run(gsc, window)).toEqual({ status: "disconnected" });
    expect(f.read).not.toHaveBeenCalled();
    f.current.mockResolvedValueOnce(f.record).mockResolvedValueOnce({ ...f.record, revision: 4 });
    expect(await f.run(gsc, window)).toEqual({ status: "unavailable" });
    f.read.mockResolvedValueOnce(null);
    expect(await f.run(gsc, window)).toEqual({ status: "no_data" });
    f.read.mockImplementationOnce((_scope, q, revision) =>
      Promise.resolve({
        ...q,
        filter: { ...q.filter, value: "https://other.test/" },
        revision,
        timezone: "UTC",
        quality: "complete",
        rows: [],
      }),
    );
    expect(await f.run(gsc, window)).toEqual({ status: "unsupported" });
    f.read.mockImplementationOnce((_scope, q, revision) =>
      Promise.resolve({
        ...q,
        revision,
        timezone: "UTC",
        quality: "complete",
        rows: [{ day: window.from, primary: -1, keyEvents: null }],
      }),
    );
    expect(await f.run(gsc, window)).toEqual({ status: "unsupported" });
  });
});
