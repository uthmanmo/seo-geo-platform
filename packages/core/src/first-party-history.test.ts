import { expect, it } from "vitest";
import { compareFirstPartySearchWindows, firstPartyHistoryWindows } from "./first-party-history.ts";

it("builds equal windows for leap dates without a timezone conversion", () => {
  expect(firstPartyHistoryWindows({ from: "2024-03-01", through: "2024-03-02" })).toEqual({
    current: { from: "2024-03-01", through: "2024-03-02" },
    prior: { from: "2024-02-28", through: "2024-02-29" },
    length: 2,
  });
  for (const period of [
    { from: "2023-02-29", through: "2023-03-02" },
    { from: "2024-03-01", through: "2024-02-29" },
    { from: "2024-01-01", through: "2024-02-01" },
    { from: "0001-01-01", through: "0001-01-01" },
    { from: "2024-03-01T00:00:00Z", through: "2024-03-01" },
  ])
    expect(firstPartyHistoryWindows(period)).toBeNull();
});

const scope = { lineage: "workspace/site/property/r1", timezone: "America/Los_Angeles" };
const current = {
  ...scope,
  period: { from: "2024-03-10", through: "2024-03-11" },
  rows: [
    { day: "2024-03-10", quality: "complete", clicks: 1, impressions: 2 },
    { day: "2024-03-11", quality: "complete", clicks: 1, impressions: 8 },
  ],
} as const;
const prior = {
  ...scope,
  period: { from: "2024-03-08", through: "2024-03-09" },
  rows: [
    { day: "2024-03-08", quality: "complete", clicks: 0, impressions: 0 },
    { day: "2024-03-09", quality: "complete", clicks: 0, impressions: 0 },
  ],
} as const;

it("weights CTR by impressions; a zero baseline yields an absolute change only", () => {
  expect(compareFirstPartySearchWindows(current, prior)).toEqual({
    current: { clicks: 2, impressions: 10, ctr: 0.2 },
    prior: { clicks: 0, impressions: 0, ctr: null },
    absoluteClicks: 2,
    relativeClicks: null,
  });
});

it("refuses cross-lineage, mixed-zone, missing, duplicate, partial, null and out-of-range rows", () => {
  for (const invalid of [
    { ...prior, lineage: "different-property" },
    { ...prior, timezone: "UTC" },
    { ...prior, rows: [prior.rows[0]] },
    { ...prior, rows: [prior.rows[0], prior.rows[0]] },
    { ...prior, rows: [prior.rows[0], { ...prior.rows[1], quality: "partial" as const }] },
    { ...prior, rows: [prior.rows[0], { ...prior.rows[1], impressions: null }] },
    { ...prior, rows: [prior.rows[0], { ...prior.rows[1], day: "2024-03-10" }] },
  ])
    expect(compareFirstPartySearchWindows(current, invalid)).toBeNull();
});
