import { expect, it } from "vitest";
import {
  compareShareOfVoiceFixtures as compare,
  shareOfVoiceFixture as calculate,
} from "./seo-share-of-voice.fixture.ts";

const cohort = {
  id: "fixture",
  revision: "1",
  sourceVersion: "test-ranks-v1",
  curveVersion: "test-curve-v1",
  locale: "ar",
  market: "SA",
  engine: "fixture",
  device: "mobile",
  match: "exact_host",
  hosts: ["a.test", "b.test"],
  keywords: [
    { id: "one", label: "عزل حراري", weight: 2 },
    { id: "two", label: "testing", weight: 3 },
  ],
  curve: [100, 50, 25],
  minimumCoverageBps: 5000,
  weightMode: "fixture_volume",
} as const;
const snapshot = {
  cohortId: "fixture",
  cohortRevision: "1",
  sourceVersion: "test-ranks-v1",
  day: "2024-02-29",
  observations: [
    {
      keywordId: "one",
      status: "observed",
      results: [
        { host: "a.test", position: 2, kind: "organic" },
        { host: "a.test", position: 3, kind: "organic" },
        { host: "a.test", position: 1, kind: "paid" },
        { host: "b.test", position: 1, kind: "organic" },
      ],
    },
    { keywordId: "two", status: "failed", results: [] },
  ],
} as const;
const invalid = { status: "invalid_fixture" };

it("uses the best organic rank and a common observed subset, returning unrounded exact scores", () => {
  expect(calculate(cohort, snapshot)).toMatchObject({
    status: "calculated",
    denominator: 300,
    domains: [
      { host: "a.test", numerator: 100, share: 1 / 3 },
      { host: "b.test", numerator: 200, share: 2 / 3 },
    ],
    trace: { coverage: { included: 1, expected: 2 }, includedKeywordIds: ["one"] },
  });
});
it("keeps successful non-ranking distinct from unknown and does not define a zero-denominator share", () => {
  expect(calculate({ ...cohort, minimumCoverageBps: 5001 }, snapshot)).toMatchObject({
    status: "insufficient_coverage",
  });
  const observed = {
    ...snapshot,
    observations: [
      {
        keywordId: "one",
        status: "observed",
        results: [{ host: "www.a.test", position: 1, kind: "organic" }],
      },
    ],
  } as const;
  expect(calculate(cohort, observed)).toMatchObject({
    status: "calculated",
    denominator: 0,
    domains: [
      { numerator: 0, share: null },
      { numerator: 0, share: null },
    ],
  });
  expect(calculate(cohort, { ...observed, observations: [] })).toMatchObject({
    status: "insufficient_coverage",
  });
});
it("rejects mismatched revision or source, duplicate identities and silent weight-mode fallback", () => {
  expect(calculate(cohort, { ...snapshot, cohortRevision: "different" })).toEqual(invalid);
  expect(calculate(cohort, { ...snapshot, sourceVersion: "different" })).toEqual(invalid);
  expect(calculate({ ...cohort, hosts: ["a.test", "a.test"] }, snapshot)).toEqual(invalid);
  expect(
    calculate(
      {
        ...cohort,
        keywords: [cohort.keywords[0], { id: "new", label: " عزل  حراري ", weight: 1 }],
      },
      snapshot,
    ),
  ).toEqual(invalid);
  expect(calculate({ ...cohort, weightMode: "equal" }, snapshot)).toEqual(invalid);
  expect(
    calculate(
      { ...cohort, revision: "2", hosts: [...cohort.hosts, "new.test"] },
      { ...snapshot, cohortRevision: "2" },
    ),
  ).toMatchObject({
    status: "calculated",
    trace: { revision: "2", trackedHosts: ["a.test", "b.test", "new.test"] },
  });
});

it("keeps changed comparison sets separate even if a fixture mislabels its revision", () => {
  const base = calculate(cohort, snapshot);
  const different = calculate({ ...cohort, hosts: [...cohort.hosts, "other.test"] }, snapshot);
  if (base.status !== "calculated" || different.status !== "calculated") throw new Error("fixture");
  expect(different.trace.cohortFingerprint).not.toBe(base.trace.cohortFingerprint);
});

it("compares only same tracked keywords and configuration with defined shares", () => {
  const priorSnapshot = { ...snapshot, day: "2024-02-28" };
  const prior = calculate(cohort, priorSnapshot);
  const recent = calculate(cohort, snapshot);
  expect(compare(recent, prior)).toEqual({
    status: "compared",
    from: "2024-02-28",
    through: "2024-02-29",
    changes: [
      { host: "a.test", shareChange: 0 },
      { host: "b.test", shareChange: 0 },
    ],
  });
  const otherKeywords = calculate(cohort, {
    ...priorSnapshot,
    observations: [
      { keywordId: "two", status: "observed", results: snapshot.observations[0].results },
    ],
  });
  const relabeled = calculate(
    {
      ...cohort,
      keywords: [{ ...cohort.keywords[0], label: "different query" }, cohort.keywords[1]],
    },
    priorSnapshot,
  );
  const changedHost = calculate({ ...cohort, hosts: [...cohort.hosts, "c.test"] }, priorSnapshot);
  const withoutRanks = calculate(cohort, {
    ...priorSnapshot,
    observations: [{ keywordId: "one", status: "observed", results: [] }],
  });
  for (const incompatible of [recent, otherKeywords, relabeled, changedHost, withoutRanks]) {
    expect(compare(recent, incompatible)).toEqual({ status: "not_comparable" });
  }
});
