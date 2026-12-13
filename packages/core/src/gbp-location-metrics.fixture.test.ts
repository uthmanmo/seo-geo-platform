import { expect, it } from "vitest";
import { readGbpLocationMetricsFixture } from "./gbp-location-metrics.fixture.ts";

const binding = { workspaceId: "demo-workspace", siteId: "demo-site", locationId: "demo-location" };
const grant = { ...binding, ownerId: "demo-owner", state: "allowed", revision: 1 } as const;
const snapshot = {
  ...binding,
  revision: 1,
  day: "2024-02-29",
  market: "SA",
  websiteClicks: 0,
};
const input = { binding, actorId: grant.ownerId, grant, snapshot };

it("returns only the approved aggregate and preserves a measured zero", () => {
  expect(
    readGbpLocationMetricsFixture({ ...input, snapshot: { ...snapshot, extra: "discard" } }),
  ).toEqual({
    status: "available",
    day: "2024-02-29",
    market: "SA",
    websiteClicks: 0,
  });
  expect(
    readGbpLocationMetricsFixture({ ...input, snapshot: { ...snapshot, websiteClicks: null } }),
  ).toEqual({ status: "missing" });
});

it("withholds data on missing permission, a different actor or binding, or stale data", () => {
  expect(readGbpLocationMetricsFixture({ ...input, grant: null })).toEqual({ status: "denied" });
  expect(readGbpLocationMetricsFixture({ ...input, actorId: "not-the-owner" })).toEqual({
    status: "denied",
  });
  for (const field of ["workspaceId", "siteId", "locationId"] as const) {
    expect(
      readGbpLocationMetricsFixture({ ...input, grant: { ...grant, [field]: "wrong" } }),
    ).toEqual({ status: "denied" });
    expect(
      readGbpLocationMetricsFixture({ ...input, snapshot: { ...snapshot, [field]: "wrong" } }),
    ).toEqual({ status: "unavailable" });
  }
  expect(
    readGbpLocationMetricsFixture({ ...input, snapshot: { ...snapshot, revision: 2 } }),
  ).toEqual({ status: "unavailable" });
});

it("distinguishes revoked consent, denied permission, and stopped use without returning metrics", () => {
  for (const state of ["revoked", "denied", "stopped"] as const) {
    expect(readGbpLocationMetricsFixture({ ...input, grant: { ...grant, state } })).toEqual({
      status: state,
    });
  }
});

it("rejects invalid dates, market labels, counts, and grant revisions", () => {
  for (const invalid of [
    { day: "2023-02-29" },
    { market: "invalid" },
    { websiteClicks: -1 },
    { websiteClicks: 0.2 },
  ]) {
    expect(
      readGbpLocationMetricsFixture({ ...input, snapshot: { ...snapshot, ...invalid } }),
    ).toEqual({ status: "unavailable" });
  }
  expect(readGbpLocationMetricsFixture({ ...input, grant: { ...grant, revision: 0 } })).toEqual({
    status: "denied",
  });
});
