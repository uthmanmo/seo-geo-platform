import { expect, it } from "vitest";
import { detectCannibalizationFixture as detectInScope } from "./keyword-cannibalization.fixture.ts";

type Window = Parameters<typeof detectInScope>[1];
const scope = { workspaceId: "fixture-workspace", siteId: "fixture-site" };
const cohort = {
  ...scope,
  lineage: "a/s/gsc/r1",
  host: "example.test",
  query: "العزل الحراري",
  country: "SA",
  device: "mobile",
  searchType: "web",
} as const;
const pageA = "https://example.test/services/a";
const pageB = "https://example.test/services/b";
const rule = {
  version: "fixture-v1",
  minPageImpressions: 28,
  minWindowImpressions: 84,
  minLeadBasisPoints: 2000,
} as const;
function window(first: number, last: number, a: number, b: number): Window {
  const day = (i: number) => `2024-02-${String(i).padStart(2, "0")}`;
  return {
    cohort,
    coverage: "reported",
    period: { from: day(first), through: day(last) },
    rows: Array.from({ length: 14 }, (_, i) => [
      { day: day(first + i), page: pageA, impressions: a, clicks: 0 },
      { day: day(first + i), page: pageB, impressions: b, clicks: 1 },
    ]).flat(),
  };
}
const now = window(15, 28, 4, 2);
const before = window(1, 14, 2, 4);
const unknown = { status: "insufficient_evidence" };
const detect = (recent: Window, prior: Window, config: Parameters<typeof detectInScope>[3]) =>
  detectInScope(scope, recent, prior, config);

it("flags a strong switch for an exact Arabic query and preserves the actual source URLs", () => {
  expect(detect(now, before, rule)).toMatchObject({
    status: "candidate",
    cohort,
    current: { leader: pageA, total: 84 },
    prior: {
      leader: pageB,
      pages: [
        { page: pageB, impressions: 56, clicks: 14 },
        { page: pageA, impressions: 28, clicks: 0 },
      ],
    },
    limitation: "query_page_rows_observed_only",
  });
  expect(detect(now, window(1, 14, 4, 2), rule)).toMatchObject({
    status: "multiple_pages_observed",
  });
});
it("excludes gaps, ties, weak leaders, suppression and reduced impressions", () => {
  const first = before.rows[0];
  if (!first) throw new Error("fixture");
  for (const bad of [
    { ...before, rows: before.rows.slice(2) },
    { ...before, rows: [...before.rows, first] },
    window(1, 14, 3, 3),
    window(1, 14, 3, 4),
    window(1, 14, 1, 4),
    { ...before, coverage: "suppressed_or_unknown" as const },
  ])
    expect(detect(now, bad, rule)).toEqual(unknown);
  expect(detect(now, before, { ...rule, minWindowImpressions: 85 })).toEqual(unknown);
  expect(detect(now, before, { ...rule, minLeadBasisPoints: 3333 })).toMatchObject({
    status: "candidate",
  });
  expect(detect(now, before, { ...rule, minLeadBasisPoints: 3334 })).toEqual(unknown);
});
it("does not merge variants, sites, devices, disjoint timing or off-host URLs", () => {
  for (const change of [
    { lineage: "other" },
    { query: "عزل حراري" },
    { device: "desktop" as const },
    { country: "AE" },
    { searchType: "image" },
  ])
    expect(detect(now, { ...before, cohort: { ...cohort, ...change } }, rule)).toEqual(unknown);
  expect(
    detect(now, { ...before, period: { ...before.period, through: "2024-02-13" } }, rule),
  ).toEqual(unknown);
  expect(
    detect(
      now,
      {
        ...before,
        rows: before.rows.map((r) => ({
          ...r,
          page: r.page.replace("example.test", "wrong.test"),
        })),
      },
      rule,
    ),
  ).toEqual(unknown);
});

it("does not let same-host windows establish the selected workspace or site", () => {
  for (const wrong of [{ workspaceId: "other" }, { siteId: "other" }]) {
    const other = { ...cohort, ...wrong };
    expect(detect({ ...now, cohort: other }, { ...before, cohort: other }, rule)).toEqual(unknown);
    expect(detect(now, { ...before, cohort: other }, rule)).toEqual(unknown);
    expect(detectInScope(other, now, before, rule)).toEqual(unknown);
  }
  expect(detectInScope({ ...scope, siteId: "" }, now, before, rule)).toEqual(unknown);
});
