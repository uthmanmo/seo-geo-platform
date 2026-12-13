import { expect, it } from "vitest";
import { createFictionalCompetitiveAdNotes } from "./competitive-ad-notes.fixture.ts";

const scope = { workspaceId: "fixture-team", siteId: "fixture-site", userId: "fixture-author" };
const input = {
  observation: "message_theme",
  observedDay: "2026-01-15",
  market: "fictional_market",
} as const;

it("stages a manual observation with an inert fictional source and no performance claims", () => {
  const desk = createFictionalCompetitiveAdNotes(scope);
  expect(desk.read(scope)).toBeNull();
  const note = desk.record(scope, input);
  expect(note).toEqual({
    ...input,
    source: "manual_fictional",
    domain: "competitor.invalid",
    sourceLink: "https://competitor.invalid/example",
    authorId: scope.userId,
    revision: 1,
  });
  expect(desk.read(scope)).toEqual(note);
  expect(Object.keys(desk).sort()).toEqual(["read", "record"]);
});

it("does not accept or expose notes across an author, workspace or site boundary", () => {
  const desk = createFictionalCompetitiveAdNotes(scope);
  desk.record(scope, input);
  for (const patch of [
    { workspaceId: "outside" },
    { siteId: "same-domain-other-site" },
    { userId: "other-author" },
  ]) {
    expect(desk.record({ ...scope, ...patch }, input)).toBeNull();
    expect(desk.read({ ...scope, ...patch })).toBeNull();
  }
  expect(desk.read(scope)?.revision).toBe(1);
  expect(desk.record(scope, { ...input, observation: "landing_page_theme" })?.revision).toBe(2);
});

it("rejects unknown observations, calendar dates and markets without retaining injected data", () => {
  const desk = createFictionalCompetitiveAdNotes(scope);
  for (const change of [
    { observedDay: "2026-02-29" },
    { observedDay: "2026-01-01T00:00:00Z" },
    { market: "live_market" },
    { observation: "competitor_bid" },
  ])
    expect(desk.record(scope, { ...input, ...change })).toBeNull();
  expect(desk.read(scope)).toBeNull();
  const extra = { ...input, sourceLink: "https://another.invalid", spend: 100 };
  expect(desk.record(scope, extra)).toMatchObject({
    sourceLink: "https://competitor.invalid/example",
  });
  expect(desk.read(scope)).not.toHaveProperty("spend");
});
