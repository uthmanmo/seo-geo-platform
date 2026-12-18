import { expect, it } from "vitest";
import { historyCoverageFixture as coverage } from "./history-coverage.fixture.ts";

const scope = { workspaceId: "workspace-one", siteId: "site-one" };
const window = { from: "2024-02-28", through: "2024-03-01" };
const connection = { property: "properties/123", revision: 1 };
const ga4Observed = { ...connection, reportShape: "ga4_exact_organic_host" };
const gscObserved = { ...connection, reportShape: "gsc_origin_page_prefix" };

const auditFact = (snapshots: readonly { day: string; snapshotId: string }[]) => ({
  kind: "audit" as const,
  ...scope,
  timezone: "UTC" as const,
  snapshots,
});

const ga4Fact = (overrides: Record<string, unknown>) => ({
  kind: "ga4" as const,
  ...scope,
  connection,
  sync: "idle" as const,
  timezone: "America/Los_Angeles",
  observed: ga4Observed,
  days: [],
  ...overrides,
});

it("refuses invalid windows and empty scope", () => {
  for (const invalid of [
    { from: "2023-02-29", through: "2024-03-01" },
    { from: "2024-03-01", through: "2024-02-29" },
    { from: "2024-01-01", through: "2024-02-15" },
    { from: "2024-03-01T00:00:00Z", through: "2024-03-01" },
    { from: "0000-12-31", through: "2024-03-01" },
  ])
    expect(coverage({ scope, window: invalid })).toBeNull();
  expect(coverage({ scope: { workspaceId: "", siteId: "site-one" }, window })).toBeNull();
});

it("fails closed when a fact belongs to another tenant or site", () => {
  expect(
    coverage({ scope, window, audit: { ...auditFact([]), workspaceId: "workspace-two" } }),
  ).toBeNull();
  expect(coverage({ scope, window, google: { ...ga4Fact({}), siteId: "site-two" } })).toBeNull();
  expect(coverage({ scope, window, google: ga4Fact({ kind: "bing" }) })).toBeNull();
});

it("covers audit snapshots as point-in-time observations in UTC", () => {
  expect(coverage({ scope, window, audit: auditFact([]) })).toEqual({
    window,
    audit: {
      status: "not_yet_observed",
      lineage: "workspace-one/site-one/audit/local",
      requested: window,
      observedDays: 0,
      timezone: "UTC",
    },
  });
  const two = auditFact([
    { day: "2024-02-29", snapshotId: "snapshot-b" },
    { day: "2024-02-29", snapshotId: "snapshot-c" },
    { day: "2024-02-28", snapshotId: "snapshot-a" },
  ]);
  expect(coverage({ scope, window, audit: two })).toEqual({
    window,
    audit: {
      status: "ready",
      lineage: "workspace-one/site-one/audit/local",
      requested: window,
      observedDays: 2,
      timezone: "UTC",
      earliestDay: "2024-02-28",
      latestDay: "2024-02-29",
    },
  });
});

it("rejects duplicate, out-of-window, non-UTC and oversized audit facts", () => {
  const snapshot = { day: "2024-02-29", snapshotId: "snapshot-a" };
  expect(
    coverage({ scope, window, audit: auditFact([snapshot, { ...snapshot, day: "2024-02-28" }]) }),
  ).toBeNull();
  expect(
    coverage({ scope, window, audit: auditFact([{ ...snapshot, day: "2024-03-02" }]) }),
  ).toBeNull();
  expect(
    coverage({
      scope,
      window,
      audit: { ...auditFact([snapshot]), timezone: "Asia/Riyadh" } as never,
    }),
  ).toBeNull();
  const many = Array.from({ length: 101 }, (_, index) => ({
    day: "2024-02-29",
    snapshotId: `snapshot-${String(index)}`,
  }));
  expect(coverage({ scope, window, audit: auditFact(many) })).toBeNull();
});

it("reports no connection, provider outage and import progress before coverage", () => {
  expect(coverage({ scope, window, google: ga4Fact({ connection: null }) })).toEqual({
    window,
    google: {
      status: "no_connection",
      lineage: "workspace-one/site-one/ga4/none",
      requested: window,
      observedDays: 0,
    },
  });
  expect(coverage({ scope, window, google: ga4Fact({ sync: "unavailable" }) })).toEqual({
    window,
    google: {
      status: "provider_unavailable",
      lineage: JSON.stringify([
        scope.workspaceId,
        scope.siteId,
        "ga4",
        "ga4_exact_organic_host",
        "properties/123",
        1,
      ]),
      requested: window,
      observedDays: 0,
    },
  });
  expect(coverage({ scope, window, google: ga4Fact({ sync: "importing" }) })).toEqual({
    window,
    google: {
      status: "importing",
      lineage: JSON.stringify([
        scope.workspaceId,
        scope.siteId,
        "ga4",
        "ga4_exact_organic_host",
        "properties/123",
        1,
      ]),
      requested: window,
      observedDays: 0,
    },
  });
  expect(coverage({ scope, window, google: ga4Fact({}) })).toEqual({
    window,
    google: {
      status: "not_yet_observed",
      lineage: JSON.stringify([
        scope.workspaceId,
        scope.siteId,
        "ga4",
        "ga4_exact_organic_host",
        "properties/123",
        1,
      ]),
      requested: window,
      observedDays: 0,
    },
  });
});

it("keeps a measured zero as a valid observation across a leap day", () => {
  const days = [
    { day: "2024-02-28", quality: "complete" as const, value: 0 },
    { day: "2024-02-29", quality: "complete" as const, value: 5 },
    { day: "2024-03-01", quality: "complete" as const, value: 0 },
  ];
  expect(coverage({ scope, window, google: ga4Fact({ days }) })).toEqual({
    window,
    google: {
      status: "ready",
      lineage: JSON.stringify([
        scope.workspaceId,
        scope.siteId,
        "ga4",
        "ga4_exact_organic_host",
        "properties/123",
        1,
      ]),
      requested: window,
      observedDays: 3,
      timezone: "America/Los_Angeles",
      earliestDay: "2024-02-28",
      latestDay: "2024-03-01",
    },
  });
});

it("never turns a missing or null observation into a zero", () => {
  const interior = coverage({
    scope,
    window,
    google: ga4Fact({
      days: [
        { day: "2024-02-28", quality: "complete", value: 3 },
        { day: "2024-03-01", quality: "complete", value: 4 },
      ],
    }),
  });
  expect(interior?.google).toMatchObject({
    status: "partial",
    observedDays: 2,
    missingDays: ["2024-02-29"],
  });
  const nullRow = coverage({
    scope,
    window,
    google: ga4Fact({
      days: [
        { day: "2024-02-28", quality: "complete", value: 3 },
        { day: "2024-02-29", quality: "complete", value: null },
        { day: "2024-03-01", quality: "complete", value: 4 },
      ],
    }),
  });
  expect(nullRow?.google).toMatchObject({ status: "partial", missingDays: ["2024-02-29"] });
  const partialRow = coverage({
    scope,
    window,
    google: ga4Fact({
      days: [
        { day: "2024-02-28", quality: "complete", value: 3 },
        { day: "2024-02-29", quality: "partial", value: 4 },
        { day: "2024-03-01", quality: "complete", value: 4 },
      ],
    }),
  });
  expect(partialRow?.google).toMatchObject({ status: "partial", missingDays: ["2024-02-29"] });
});

it("uses explicit fixture freshness rather than guessing from trailing gaps", () => {
  const days = [{ day: "2024-02-28", quality: "complete" as const, value: 3 }];
  expect(coverage({ scope, window, google: ga4Fact({ days }) })?.google?.status).toBe("partial");
  const stale = coverage({
    scope,
    window,
    google: ga4Fact({
      days,
      sync: "stale",
    }),
  });
  expect(stale?.google).toMatchObject({
    status: "stale",
    observedDays: 1,
    earliestDay: "2024-02-28",
    latestDay: "2024-02-28",
    missingDays: ["2024-02-29", "2024-03-01"],
  });
});

it("refuses to splice a different property or revision into the current lineage", () => {
  const days = [{ day: "2024-02-29", quality: "complete" as const, value: 1 }];
  expect(
    coverage({
      scope,
      window,
      google: ga4Fact({ days, observed: { ...ga4Observed, property: "properties/999" } }),
    }),
  ).toBeNull();
  expect(
    coverage({
      scope,
      window,
      google: ga4Fact({ days, observed: { ...ga4Observed, revision: 2 } }),
    }),
  ).toBeNull();
  expect(
    coverage({
      scope,
      window,
      google: ga4Fact({ days, connection: { property: "", revision: 1 } }),
    }),
  ).toBeNull();
  expect(
    coverage({
      scope,
      window,
      google: ga4Fact({ days, connection: { property: "properties/123", revision: 0 } }),
    }),
  ).toBeNull();
});

it("rejects malformed days, invalid timezones and negative or fractional values", () => {
  const good = { day: "2024-02-29", quality: "complete" as const, value: 1 };
  for (const days of [
    [good, good],
    [{ ...good, day: "2024-03-02" }],
    [{ ...good, value: -1 }],
    [{ ...good, value: 1.5 }],
    [{ ...good, day: "2024-02-30" }],
  ])
    expect(coverage({ scope, window, google: ga4Fact({ days }) })).toBeNull();
  expect(
    coverage({ scope, window, google: ga4Fact({ days: [good], timezone: "Mars/Olympus" }) }),
  ).toBeNull();
  expect(
    coverage({ scope, window, google: ga4Fact({ days: [good], timezone: undefined }) }),
  ).toBeNull();
});

it("accepts a source timezone at the UTC boundary and keeps sources separate", () => {
  const days = [
    { day: "2024-02-28", quality: "complete" as const, value: 1 },
    { day: "2024-02-29", quality: "complete" as const, value: 2 },
    { day: "2024-03-01", quality: "complete" as const, value: 3 },
  ];
  const result = coverage({
    scope,
    window,
    audit: auditFact([{ day: "2024-02-29", snapshotId: "snapshot-a" }]),
    google: ga4Fact({ kind: "gsc", observed: gscObserved, days, timezone: "Pacific/Kiritimati" }),
  });
  expect(result?.google).toMatchObject({
    status: "ready",
    lineage: JSON.stringify([
      scope.workspaceId,
      scope.siteId,
      "gsc",
      "gsc_origin_page_prefix",
      "properties/123",
      1,
    ]),
    timezone: "Pacific/Kiritimati",
    observedDays: 3,
  });
  expect(result?.audit).toMatchObject({ status: "ready", observedDays: 1, timezone: "UTC" });
});

it("rejects unlabeled rows and treats all-partial rows as gaps", () => {
  const days = [{ day: "2024-02-29", quality: "partial" as const, value: 0 }];
  expect(coverage({ scope, window, google: ga4Fact({ days, observed: undefined }) })).toBeNull();
  expect(coverage({ scope, window, google: ga4Fact({ days }) })?.google).toMatchObject({
    status: "partial",
    observedDays: 0,
    missingDays: ["2024-02-28", "2024-02-29", "2024-03-01"],
  });
});

it("requires the stored report shape, not just its source name and property", () => {
  const days = [{ day: "2024-02-29", quality: "complete" as const, value: 3 }];
  for (const observed of [
    connection,
    gscObserved,
    { ...ga4Observed, reportShape: "ga4_all_traffic" },
  ]) {
    expect(coverage({ scope, window, google: ga4Fact({ days, observed }) })).toBeNull();
  }
  expect(coverage({ scope, window, google: ga4Fact({ days }) })?.google).toMatchObject({
    status: "partial",
    observedDays: 1,
    earliestDay: "2024-02-29",
  });
});
