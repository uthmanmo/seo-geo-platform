import { describe, expect, it, vi } from "vitest";
import { fulfillGscReportFixture } from "./gsc-report-fulfillment.fixture.ts";

const input = { workspaceId: "w", siteId: "s", from: "2024-02-28", through: "2024-02-29" };
const connected = {
  workspaceId: "w",
  siteId: "s",
  status: "connected",
  provider: "gsc",
  property: "sc-domain:example.test",
  verifiedHost: "example.test",
  origin: "https://example.test",
  revision: 2,
} as const;
const body = { responseAggregationType: "byPage", rows: [{ keys: ["2024-02-29"], clicks: 0 }] };
type Request = Parameters<Parameters<typeof fulfillGscReportFixture>[0]["read"]>[0];
const read: (request: Request) => Promise<typeof body> = () => Promise.resolve(body);

describe("Search Console fixture report binding", () => {
  it("returns a partial Pacific candidate preserving measured zero and using the exact prefix", async () => {
    const reader = vi.fn(read);
    expect(
      await fulfillGscReportFixture(
        { current: () => Promise.resolve(connected), read: reader },
        input,
      ),
    ).toMatchObject({
      status: "validated",
      candidate: {
        quality: "partial",
        timezone: "America/Los_Angeles",
        rows: [{ day: "2024-02-29", clicks: 0 }],
      },
    });
    expect(reader).toHaveBeenCalledOnce();
    const request = reader.mock.calls[0]?.[0];
    expect(request?.siteUrl).toBe("sc-domain:example.test");
    expect(request?.body.dimensionFilterGroups[0].filters[0]).toEqual({
      dimension: "page",
      operator: "includingRegex",
      expression: "^https://example\\.test/",
    });
  });

  it.each([
    { revision: 3 },
    { workspaceId: "other" },
    { status: "disconnected" as const },
    { property: "https://example.test/" },
  ])("discards a result after its selected context changes", async (patch) => {
    const current = vi
      .fn()
      .mockResolvedValueOnce(connected)
      .mockResolvedValueOnce({ ...connected, ...patch });
    expect(await fulfillGscReportFixture({ current, read }, input)).toEqual({
      status: "unavailable",
    });
  });

  it("refuses a wrong site before reading", async () => {
    const reader = vi.fn(read);
    expect(
      await fulfillGscReportFixture(
        { current: () => Promise.resolve({ ...connected, siteId: "wrong" }), read: reader },
        input,
      ),
    ).toEqual({ status: "unavailable" });
    expect(reader).not.toHaveBeenCalled();
  });

  it("distinguishes absent rows from unsupported aggregation", async () => {
    const current = () => Promise.resolve(connected);
    expect(
      await fulfillGscReportFixture(
        { current, read: () => Promise.resolve({ ...body, rows: [] }) },
        input,
      ),
    ).toEqual({ status: "no_data" });
    expect(
      await fulfillGscReportFixture(
        {
          current,
          read: () => Promise.resolve({ ...body, responseAggregationType: "byProperty" }),
        },
        input,
      ),
    ).toEqual({ status: "unsupported" });
  });
});
