import { describe, expect, it } from "vitest";
import { buildGeoRecommendations, type RecResult } from "./geo-recommendations.js";

function r(
  promptId: string,
  week: string,
  engine: string,
  mentioned: boolean,
  urls: string[] = [],
): RecResult {
  return { promptId, week, engine, mentioned, sources: urls.map((url) => ({ url })) };
}

// Fake seeded data: 7 prompts, one per situation.
const prompts = [
  { id: "p-none", active: true },
  { id: "p-first", active: true },
  { id: "p-never", active: true },
  { id: "p-lost", active: true },
  { id: "p-down", active: true },
  { id: "p-part", active: true },
  { id: "p-up", active: true },
  { id: "p-ok", active: true },
  { id: "p-off", active: false },
];
const results: RecResult[] = [
  r("p-first", "2026-W50", "e1", false),
  r("p-never", "2026-W49", "e1", false, ["https://www.Example.com/a", "https://example.com/b"]),
  r("p-never", "2026-W50", "e1", false, ["https://other.org/x", "https://example.com/c"]),
  r("p-lost", "2026-W49", "e1", true),
  r("p-lost", "2026-W50", "e1", false),
  r("p-down", "2026-W49", "e1", true),
  r("p-down", "2026-W49", "e2", true),
  r("p-down", "2026-W50", "e1", true),
  r("p-down", "2026-W50", "e2", false),
  r("p-part", "2026-W50", "e1", true),
  r("p-part", "2026-W50", "e2", false),
  r("p-up", "2026-W49", "e1", false),
  r("p-up", "2026-W49", "e2", true),
  r("p-up", "2026-W50", "e1", true),
  r("p-up", "2026-W50", "e2", true),
  r("p-ok", "2026-W49", "e1", true),
  r("p-ok", "2026-W50", "e1", true),
  r("p-off", "2026-W50", "e1", false),
];

describe("buildGeoRecommendations", () => {
  const report = buildGeoRecommendations(prompts, results);
  const by = (id: string) => report.recommendations.find((x) => x.promptId === id);

  it("classifies each situation", () => {
    expect(by("p-none")?.code).toBe("no_data");
    expect(by("p-first")?.code).toBe("not_mentioned_yet");
    expect(by("p-never")?.code).toBe("never_mentioned");
    expect(by("p-lost")?.code).toBe("lost_visibility");
    expect(by("p-down")?.code).toBe("declining");
    expect(by("p-part")?.code).toBe("partial_coverage");
    expect(by("p-up")?.code).toBe("improving");
    expect(by("p-ok")?.code).toBe("maintain");
  });

  it("skips inactive prompts", () => {
    expect(by("p-off")).toBeUndefined();
    expect(report.recommendations).toHaveLength(8);
  });

  it("orders high before medium before low, then by code and prompt id", () => {
    const order = report.recommendations.map((x) => x.priority);
    expect(order).toEqual(
      [...order].sort(
        (a, b) => ["high", "medium", "low"].indexOf(a) - ["high", "medium", "low"].indexOf(b),
      ),
    );
    expect(report.recommendations.slice(0, 2).map((x) => x.promptId)).toEqual([
      "p-lost",
      "p-never",
    ]);
  });

  it("reports numbers from the data, counts engines, never names them", () => {
    expect(by("p-down")?.evidence).toMatchObject({
      weeksWithData: 2,
      latestWeek: "2026-W50",
      latestRate: 0.5,
      previousRate: 1,
      enginesMissing: 1,
    });
    expect(JSON.stringify(report)).not.toMatch(/"e1"|"e2"|engine":/);
  });

  it("lists the top source hosts of the latest week, merged by host, at most 3", () => {
    expect(by("p-never")?.evidence.topSourceHosts).toEqual(["example.com", "other.org"]);
  });

  it("ignores non-http source links", () => {
    const x = buildGeoRecommendations(
      [{ id: "a", active: true }],
      [r("a", "2026-W50", "e", false, ["javascript:alert(1)", "not a url", "https://ok.com/z"])],
    );
    expect(x.recommendations[0]?.evidence.topSourceHosts).toEqual(["ok.com"]);
  });

  it("computes the overall latest rate over active prompts with data, and null with none", () => {
    expect(report.overallLatestRate).toBeCloseTo(0.5, 5);
    expect(buildGeoRecommendations([{ id: "a", active: true }], []).overallLatestRate).toBeNull();
    expect(report.counts.never_mentioned).toBe(1);
  });
});
