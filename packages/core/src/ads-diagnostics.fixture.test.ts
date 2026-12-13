import { expect, it } from "vitest";
import { readFictionalAdsDiagnostics } from "./ads-diagnostics.fixture.ts";

const scope = {
  workspaceId: "fixture-team",
  accountId: "fixture-ads",
  revision: 1,
  currency: "SAR",
  timeZone: "Asia/Riyadh",
  window: "fixture-window",
  ruleset: "fixture_v1",
  attributionConfig: { conversionSet: "fixture_primary", lookbackDays: 30 },
} as const;
const row = {
  approval: "disapproved",
  spendMicros: 42,
  conversions: 0,
  baseline: "sufficient",
  adjustment: "none",
  currency: "SAR",
} as const;
const report = {
  ...scope,
  access: "allowed",
  coverage: "complete",
  attribution: "settled",
  row,
} as const;

it("returns read-only evidence with zero distinct from missing", () => {
  expect(readFictionalAdsDiagnostics(scope, report)).toMatchObject({
    status: "ready",
    findings: [
      { rule: "reported_disapproval" },
      {
        rule: "spend_with_no_recorded_conversion",
        spendMicros: 42,
        conversions: 0,
        currency: "SAR",
      },
    ],
  });
  for (const patch of [
    { conversions: null },
    { conversions: 1 },
    { spendMicros: 0 },
    { baseline: "insufficient" },
    { adjustment: "present" },
  ]) {
    expect(
      readFictionalAdsDiagnostics(scope, { ...report, row: { ...row, ...patch } }),
    ).toMatchObject({ status: "ready", findings: [{ rule: "reported_disapproval" }] });
  }
});

it("withholds financial conclusions for incomplete or delayed evidence", () => {
  expect(readFictionalAdsDiagnostics(scope, { ...report, attribution: "pending" })).toMatchObject({
    status: "conversion_lag",
    findings: [{ rule: "reported_disapproval" }],
  });
  expect(readFictionalAdsDiagnostics(scope, { ...report, coverage: "partial" })).toEqual({
    status: "partial",
  });
  expect(readFictionalAdsDiagnostics(scope, { ...report, row: null })).toEqual({
    status: "missing",
  });
});

it("rejects a mismatch on any boundary, unknown metrics and absent permission", () => {
  for (const patch of [
    { workspaceId: "other" },
    { accountId: "other" },
    { revision: 2 },
    { currency: "USD" },
    { timeZone: "UTC" },
    { window: "other" },
  ]) {
    expect(readFictionalAdsDiagnostics(scope, { ...report, ...patch })).toEqual({
      status: "mismatch",
    });
  }
  for (const patch of [{ currency: "USD" }, { spendMicros: -1 }, { conversions: Infinity }]) {
    expect(readFictionalAdsDiagnostics(scope, { ...report, row: { ...row, ...patch } })).toEqual({
      status: "invalid",
    });
  }
  expect(readFictionalAdsDiagnostics(scope, { ...report, access: "revoked" })).toEqual({
    status: "revoked",
  });
  expect(readFictionalAdsDiagnostics(scope, { ...report, access: "blocked" })).toEqual({
    status: "blocked",
  });
});

it("does not use settled conversion evidence from another attribution definition", () => {
  expect(readFictionalAdsDiagnostics(scope, { ...report, ruleset: "fixture_v2" })).toEqual({
    status: "mismatch",
  });
  expect(readFictionalAdsDiagnostics(scope, { ...report, attributionConfig: null })).toEqual({
    status: "mismatch",
  });

  expect(
    readFictionalAdsDiagnostics(scope, {
      ...report,
      attributionConfig: { ...scope.attributionConfig, conversionSet: "fixture_all" },
    }),
  ).toEqual({ status: "mismatch" });
  expect(
    readFictionalAdsDiagnostics(scope, {
      ...report,
      attributionConfig: { ...scope.attributionConfig, lookbackDays: 7 },
    }),
  ).toEqual({ status: "mismatch" });
  expect(
    readFictionalAdsDiagnostics(scope, {
      ...report,
      access: "revoked",
      attributionConfig: { ...scope.attributionConfig, lookbackDays: 7 },
    }),
  ).toEqual({ status: "revoked" });
});
