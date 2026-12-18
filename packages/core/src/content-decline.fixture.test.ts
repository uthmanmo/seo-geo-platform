import { expect, it } from "vitest";
import { contentDeclineFixture as check } from "./content-decline.fixture.ts";
type Input = Parameters<typeof check>[0];
const scope = {
  workspaceId: "one",
  siteId: "site",
  page: "https://example.test/article",
  lineage: "rev1",
  searchType: "web",
  segment: "all",
} as const;
const fixture = (
  dates: readonly string[],
  clicks: readonly number[],
  impressions = 20,
): Input["prior"] => ({
  scope,
  lineage: scope.lineage,
  timezone: "Asia/Riyadh",
  period: { from: dates.at(0) ?? "", through: dates.at(-1) ?? "" },
  disposition: "canonical",
  rows: dates.map((day, i) => ({
    day,
    clicks: clicks[i] ?? null,
    impressions,
    quality: "complete",
  })),
});
const dates = ["2024-03-01", "2024-03-02", "2024-03-03"];
const priorDates = ["2024-02-27", "2024-02-28", "2024-02-29"];
const input: Input = {
  scope,
  allowedFixtureRead: true,
  thresholds: {
    version: "fixture-v1",
    minimumBaselineClicks: 20,
    minimumClickDropBps: 2000,
    minimumDecliningDays: 2,
    impressionDropBps: 2000,
  },
  current: fixture(dates, [5, 5, 5]),
  prior: fixture(priorDates, [10, 10, 10]),
};
it("finds a sustained change across the leap boundary and distinguishes impression patterns", () => {
  expect(check(input)).toMatchObject({
    status: "observed_decline",
    cause: "not_assessed",
    pattern: "clicks_declined_without_matching_impression_drop",
    trace: { decliningDays: 3, change: { absoluteClicks: -15, relativeClicks: -0.5 } },
  });
  expect(check({ ...input, current: fixture(dates, [5, 5, 5], 12) })).toMatchObject({
    status: "observed_decline",
    pattern: "clicks_and_impressions_declined",
  });
});
it("does not flag one noisy day, low/zero baseline, partial or missing dates, or redirects", () => {
  expect(check({ ...input, current: fixture(dates, [0, 10, 10]) })).toMatchObject({
    status: "not_observed",
  });
  for (const patch of [
    { prior: fixture(priorDates, [0, 0, 0]) },
    { prior: fixture(priorDates, [3, 3, 3]) },
    { current: { ...input.current, rows: input.current.rows.slice(1) } },
    { current: { ...input.current, disposition: "redirected" as const } },
    { prior: { ...input.prior, timezone: "UTC" } },
  ])
    expect(check({ ...input, ...patch })).toEqual({ status: "insufficient_evidence" });
});
it("refuses changed lineage, segments and unauthorized or cross-tenant rows", () => {
  for (const patch of [
    { allowedFixtureRead: false },
    { prior: { ...input.prior, scope: { ...scope, workspaceId: "other" } } },
    { prior: { ...input.prior, scope: { ...scope, segment: "tablet" } } },
    { prior: { ...input.prior, lineage: "changed" } },
  ])
    expect(check({ ...input, ...patch })).toEqual({ status: "unavailable" });
});

it("adds complete same-calendar prior-year context without changing the primary signal", () => {
  const previousYear = fixture(["2023-03-01", "2023-03-02", "2023-03-03"], [5, 5, 5]);
  expect(check({ ...input, previousYear })).toMatchObject({
    status: "observed_decline",
    cause: "not_assessed",
    trace: {
      change: { absoluteClicks: -15 },
      yearOverYear: {
        period: previousYear.period,
        change: { absoluteClicks: 0, relativeClicks: 0 },
      },
    },
  });
  expect(
    check({
      ...input,
      previousYear: fixture(["2023-03-01", "2023-03-02", "2023-03-03"], [0, 0, 0]),
    }),
  ).toMatchObject({
    trace: { yearOverYear: { change: { absoluteClicks: 15, relativeClicks: null } } },
  });
});

it("withholds seasonal context when date, scope, timezone or coverage does not match", () => {
  const previousYear = fixture(["2023-03-01", "2023-03-02", "2023-03-03"], [5, 5, 5]);
  for (const invalid of [
    { ...previousYear, scope: { ...scope, workspaceId: "other" } },
    { ...previousYear, lineage: "changed" },
    { ...previousYear, timezone: "UTC" },
    { ...previousYear, rows: previousYear.rows.slice(1) },
    fixture(["2023-03-02", "2023-03-03", "2023-03-04"], [5, 5, 5]),
  ]) {
    expect(check({ ...input, previousYear: invalid })).toEqual(check(input));
  }
});

it("does not shift a leap-day comparison or silently compare unequal seasonal windows", () => {
  const current = fixture(["2024-02-28", "2024-02-29", "2024-03-01"], [5, 5, 5]);
  const prior = fixture(["2024-02-25", "2024-02-26", "2024-02-27"], [10, 10, 10]);
  const previousYear = fixture(["2023-02-28", "2023-03-01"], [5, 5]);
  const leapInput = { ...input, current, prior };
  const primary = check(leapInput);
  expect(primary).toMatchObject({ status: "observed_decline" });
  expect(check({ ...leapInput, previousYear })).toEqual(primary);
});
