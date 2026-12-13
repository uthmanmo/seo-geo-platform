import { expect, it } from "vitest";
import {
  readFictionalMarketTraffic,
  compareFictionalMarketTraffic,
} from "./market-traffic.fixture.ts";

const scope = {
  workspaceId: "fictional-team",
  subjectId: "fictional-site",
  market: "fixture-market",
  device: "mobile",
  interval: "fixture-month",
  revision: 1,
};
const report = {
  ...scope,
  source: "fictional_estimate",
  coverage: "covered",
  band: { lower: 0, upper: 10 },
} as const;

it("returns only a labeled fictional range for the covered exact scope", () => {
  expect(readFictionalMarketTraffic(scope, report)).toEqual({
    status: "available",
    source: "fictional_estimate",
    metric: "estimated_visits",
    band: { lower: 0, upper: 10 },
  });
});

it("keeps stale and uncovered segments unavailable without returning a band or zero", () => {
  for (const coverage of ["uncovered", "stale"])
    expect(readFictionalMarketTraffic(scope, { ...report, coverage })).toEqual({
      status: "not_available",
      reason: coverage,
    });
});

it("does not substitute other segments, versions or first-party observations", () => {
  for (const change of [
    { workspaceId: "other" },
    { subjectId: "other" },
    { market: "other" },
    { device: "desktop" },
    { interval: "other" },
    { revision: 2 },
  ])
    expect(readFictionalMarketTraffic(scope, { ...report, ...change })).toEqual({
      status: "scope_mismatch",
    });
  expect(readFictionalMarketTraffic(scope, { ...report, source: "ga4" })).toEqual({
    status: "wrong_source",
  });
});

it("refuses missing, invalid, or point estimates", () => {
  for (const band of [
    null,
    { lower: -1, upper: 10 },
    { lower: 10, upper: 1 },
    { lower: 0, upper: 0 },
    { lower: 0, upper: Infinity },
  ])
    expect(readFictionalMarketTraffic(scope, { ...report, band })).toEqual({
      status: "invalid_band",
    });
});

const comparison = { ...scope, interval: "2026-01" };
const earlier = { ...report, interval: "2026-01" };
const later = { ...report, interval: "2026-02", band: { lower: 11, upper: 20 } };

it("indicates a direction only when adjacent monthly bands are strictly separated", () => {
  const compare = (
    first: Parameters<typeof compareFictionalMarketTraffic>[1],
    second: Parameters<typeof compareFictionalMarketTraffic>[2],
  ) => compareFictionalMarketTraffic(comparison, first, second);
  expect(compare(earlier, later)).toMatchObject({
    status: "available",
    source: "fictional_estimate",
    direction: "up",
    earlier: { interval: "2026-01", band: earlier.band },
    later: { interval: "2026-02", band: later.band },
  });
  expect(compare({ ...earlier, band: { lower: 21, upper: 30 } }, later)).toMatchObject({
    direction: "down",
  });
  expect(compare(earlier, { ...later, band: { lower: 10, upper: 20 } })).toMatchObject({
    direction: "indeterminate",
  });
  expect(compare(earlier, { ...later, band: earlier.band })).toMatchObject({
    direction: "indeterminate",
  });
});

it("does not bridge invalid, missing or incompatible months", () => {
  for (const change of [
    { interval: "2026-01" },
    { interval: "2026-03" },
    { workspaceId: "other" },
    { device: "desktop" },
    { revision: 2 },
    { source: "ga4" },
    { coverage: "stale" },
    { coverage: "uncovered" },
    { band: null },
  ]) {
    expect(compareFictionalMarketTraffic(comparison, earlier, { ...later, ...change })).toEqual({
      status: "not_comparable",
    });
  }
  expect(compareFictionalMarketTraffic({ ...scope, interval: "2026-13" }, earlier, later)).toEqual({
    status: "not_comparable",
  });
  expect(
    compareFictionalMarketTraffic(
      { ...scope, interval: "2026-12" },
      { ...earlier, interval: "2026-12" },
      { ...later, interval: "2027-01" },
    ),
  ).toMatchObject({ direction: "up" });
});
