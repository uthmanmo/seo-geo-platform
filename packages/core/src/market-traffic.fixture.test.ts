import { expect, it } from "vitest";
import { readFictionalMarketTraffic } from "./market-traffic.fixture.ts";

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
