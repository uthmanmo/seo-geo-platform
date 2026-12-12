import { describe, expect, it } from "vitest";
import { decodeGscReport } from "./report-response.ts";

const scope = {
  property: "sc-domain:example.test",
  verifiedOrigin: "https://example.test",
  from: "2024-02-28",
  through: "2024-03-01",
};
const body = (rows: unknown) => ({ responseAggregationType: "byPage", rows });
const row = (day: string, clicks: number) => ({
  keys: [day],
  clicks,
  impressions: 12,
  ctr: 0,
  position: 3,
});

describe("offline Search Console daily decoding", () => {
  it("preserves measured zero without filling omitted Pacific days", () => {
    expect(decodeGscReport(scope, body([row("2024-02-29", 0)]))).toEqual({
      status: "decoded",
      timezone: "America/Los_Angeles",
      quality: "partial",
      rows: [{ day: "2024-02-29", clicks: 0 }],
    });
    expect(decodeGscReport(scope, { responseAggregationType: "byPage" })).toMatchObject({
      quality: "partial",
      rows: [],
    });
  });

  it("sorts a full window and keeps just the requested click metric", () => {
    const result = decodeGscReport(
      scope,
      body([row("2024-03-01", 4), row("2024-02-29", 0), row("2024-02-28", 2)]),
    );
    expect(result).toMatchObject({
      quality: "complete",
      rows: [
        { day: "2024-02-28", clicks: 2 },
        { day: "2024-02-29", clicks: 0 },
        { day: "2024-03-01", clicks: 4 },
      ],
    });
    expect(result).not.toHaveProperty("rows.0.impressions");
  });

  it.each([
    { responseAggregationType: "byProperty", rows: [] },
    { responseAggregationType: "auto", rows: [] },
    body([row("2024-02-30", 9)]),
    body([row("2024-02-27", 9)]),
    body([row("2024-02-28", 9), row("2024-02-28", 1)]),
    body([row("2024-02-28", -1)]),
    body([row("2024-02-28", 1.2)]),
    body([{ keys: ["2024-02-28", "other"], clicks: 0 }]),
    { ...body([]), metadata: { first_incomplete_date: "2024-02-28" } },
  ])("rejects incompatible or non-final evidence", (input) => {
    expect(decodeGscReport(scope, input)).toEqual({ status: "unsupported" });
  });

  it("does not decode an unsupported selected property", () => {
    expect(decodeGscReport({ ...scope, property: "sc-domain:wrong.test" }, body([]))).toEqual({
      status: "unsupported",
    });
  });
});
