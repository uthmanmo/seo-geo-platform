import { describe, expect, it } from "vitest";
import {
  positionInResults,
  rankChange,
  summarizeRanks,
  type RankObservation,
} from "./rank-tracking.ts";

const r = (url: string) => ({ url });

describe("positionInResults", () => {
  it("returns the 1-based position of the first result on the domain or its www form", () => {
    const results = [
      r("https://other.test/a"),
      r("https://www.example.com/x"),
      r("https://example.com/y"),
    ];
    expect(positionInResults(results, "example.com")).toBe(2);
  });
  it("is null when the site is absent, for lookalikes, for junk urls and for empty results", () => {
    expect(positionInResults([], "example.com")).toBeNull();
    expect(
      positionInResults(
        [
          r("https://example.com.evil.test/"),
          r("https://evilexample.com/"),
          r("https://sub.example.com/"),
          r("not a url"),
          r(""),
        ],
        "example.com",
      ),
    ).toBeNull();
  });
});

describe("rankChange", () => {
  it("covers every case", () => {
    expect(rankChange(undefined, 4)).toEqual({ direction: "new", delta: 0 });
    expect(rankChange(undefined, null)).toEqual({ direction: "not_ranked", delta: 0 });
    expect(rankChange(null, null)).toEqual({ direction: "not_ranked", delta: 0 });
    expect(rankChange(null, 7)).toEqual({ direction: "gained", delta: 0 });
    expect(rankChange(7, null)).toEqual({ direction: "lost", delta: 0 });
    expect(rankChange(5, 5)).toEqual({ direction: "same", delta: 0 });
    expect(rankChange(8, 3)).toEqual({ direction: "up", delta: 5 });
    expect(rankChange(3, 8)).toEqual({ direction: "down", delta: -5 });
  });
});

describe("summarizeRanks", () => {
  const obs = (keywordId: string, week: string, position: number | null): RankObservation => ({
    keywordId,
    week,
    position,
  });
  it("uses the latest week and the one before it, in the order of the ids given", () => {
    const s = summarizeRanks(
      ["b", "a"],
      [obs("a", "2026-W49", 9), obs("a", "2026-W50", 2), obs("b", "2026-W50", 12)],
    );
    expect(s.keywords.map((k) => k.keywordId)).toEqual(["b", "a"]);
    expect(s.keywords[1]).toEqual({
      keywordId: "a",
      week: "2026-W50",
      position: 2,
      change: { direction: "up", delta: 7 },
    });
    expect(s.keywords[0]?.change).toEqual({ direction: "new", delta: 0 });
    expect(s.counts).toEqual({
      tracked: 2,
      withData: 2,
      top3: 1,
      top10: 1,
      notRanked: 0,
      improved: 1,
      declined: 0,
    });
  });
  it("a keyword with no data is reported as no data, not as not ranked", () => {
    const s = summarizeRanks(["a", "b"], [obs("a", "2026-W50", null)]);
    expect(s.keywords[1]).toEqual({ keywordId: "b", week: null, position: null, change: null });
    expect(s.counts).toMatchObject({ tracked: 2, withData: 1, notRanked: 1 });
  });
  it("ignores other keywords and invalid positions (zero, negative, fractional, NaN)", () => {
    const s = summarizeRanks(
      ["a"],
      [
        obs("zzz", "2026-W50", 1),
        obs("a", "2026-W50", 0),
        obs("a", "2026-W50", -3),
        obs("a", "2026-W50", 2.5),
        obs("a", "2026-W50", Number.NaN),
      ],
    );
    expect(s.counts.withData).toBe(0);
  });
  it("counts a lost and a gained ranking", () => {
    const s = summarizeRanks(
      ["a", "b"],
      [
        obs("a", "2026-W49", 4),
        obs("a", "2026-W50", null),
        obs("b", "2026-W49", null),
        obs("b", "2026-W50", 6),
      ],
    );
    expect(s.counts).toMatchObject({ improved: 1, declined: 1, notRanked: 1, top10: 1 });
  });
  it("two rows for one week do not count as two weeks, and the result does not depend on input order", () => {
    const rows = [obs("a", "2026-W50", 3), obs("a", "2026-W50", 3), obs("a", "2026-W49", 5)];
    const forward = summarizeRanks(["a"], rows);
    const backward = summarizeRanks(["a"], [...rows].reverse());
    expect(forward).toEqual(backward);
    expect(forward.keywords[0]?.change).toEqual({ direction: "up", delta: 2 });
  });
  it("no keywords gives an empty summary", () => {
    expect(summarizeRanks([], [obs("a", "2026-W50", 1)])).toEqual({
      keywords: [],
      counts: {
        tracked: 0,
        withData: 0,
        top3: 0,
        top10: 0,
        notRanked: 0,
        improved: 0,
        declined: 0,
      },
    });
  });
});
