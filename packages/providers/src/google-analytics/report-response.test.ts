import { describe, expect, it } from "vitest";
import { decodeGa4Report } from "./report-response.js";

const window = { from: "2024-02-28", through: "2024-02-29" };
const row = (day: string, sessions = "0", keyEvents = "1.25") => ({
  dimensionValues: [{ value: day }],
  metricValues: [{ value: sessions }, { value: keyEvents }],
});
const fixture = {
  dimensionHeaders: [{ name: "date" }],
  metricHeaders: [{ name: "sessions" }, { name: "keyEvents" }],
  metadata: { timeZone: "Asia/Riyadh" },
  rowCount: 2,
  rows: [row("20240229"), row("20240228", "42", "0")],
};

describe("GA4 fixture response decoding", () => {
  it("preserves ordered calendar days, property timezone, zero and fractional key events", () => {
    expect(decodeGa4Report(window, fixture)).toEqual({
      status: "decoded",
      timezone: "Asia/Riyadh",
      quality: "complete",
      flags: [],
      rows: [
        { day: "2024-02-28", sessions: 42, keyEvents: 0 },
        { day: "2024-02-29", sessions: 0, keyEvents: 1.25 },
      ],
    });
  });

  it("keeps empty results empty, without carrier payload or fabricated zeros", () => {
    expect(
      decodeGa4Report(window, {
        ...fixture,
        rowCount: 0,
        rows: undefined,
        metadata: { timeZone: "Asia/Riyadh", emptyReason: "provider detail" },
      }),
    ).toEqual({
      status: "decoded",
      timezone: "Asia/Riyadh",
      quality: "partial",
      flags: ["missing_days"],
      rows: [],
    });
  });

  it("retains safe quality flags, dates, and no raw provider meta", () => {
    expect(
      decodeGa4Report(window, {
        ...fixture,
        rowCount: 1,
        rows: [row("20240229")],
        metadata: {
          timeZone: "Asia/Riyadh",
          subjectToThresholding: true,
          dataLossFromOtherRow: true,
          samplingMetadatas: [{ samplesReadCount: "10", samplingSpaceSize: "50" }],
          dataTruncationReasons: ["INTRADAY_REPORTING"],
        },
      }),
    ).toMatchObject({
      quality: "partial",
      flags: ["sampled", "thresholded", "other_row", "truncated", "missing_days"],
    });
  });

  it.each([
    { rows: [row("20240228"), row("20240228")] },
    { rows: [row("20240227"), row("20240229")] },
    { rows: [row("20240230"), row("20240229")] },
    { rows: [row("20240228", "-1"), row("20240229")] },
    { rows: [row("20240228", "9007199254740992"), row("20240229")] },
    { rows: [row("20240228", "1.2"), row("20240229")] },
    { rows: [row("20240228", "1", "1e500"), row("20240229")] },
    { rows: [row("20240228", "1", ""), row("20240229")] },
    { rowCount: 3 },
    { metricHeaders: [{ name: "keyEvents" }, { name: "sessions" }] },
    { metadata: { timeZone: "+03:00" } },
    { metadata: { timeZone: "Asia/Riyadh", subjectToThresholding: "true" } },
    {
      metadata: {
        timeZone: "Asia/Riyadh",
        schemaRestrictionResponse: { activeMetricRestrictions: [{}] },
      },
    },
  ])("rejects mismatched, unsafe, or restricted provider responses (%j)", (replace) => {
    expect(decodeGa4Report(window, { ...fixture, ...replace })).toEqual({ status: "unsupported" });
  });
});
