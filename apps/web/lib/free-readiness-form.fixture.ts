import { normalizeToolUrl } from "@seo-geo/core/free-tool";

type Failure = "invalid_url" | "rate_limited" | "busy" | "unavailable";

export type ReadinessFormOutcome =
  | { ok: true; details: "some_findings" | "no_findings"; observedAt: string }
  | { ok: false; reason: Failure };

export interface ReadinessFormFixtureInput {
  url: string;
  check: (
    normalizedUrl: string,
  ) => Promise<
    { ok: true; findingCount: number; observedAt: Date } | { ok: false; reason: Failure }
  >;
}

/** Unmounted form submission contract. It does not call fetch or enable any route. */
export async function submitReadinessFormFixture({
  url,
  check,
}: ReadinessFormFixtureInput): Promise<ReadinessFormOutcome> {
  try {
    const normalized = normalizeToolUrl(url);
    if (normalized === null) return { ok: false, reason: "invalid_url" };
    const result = await check(normalized);
    if (!result.ok) {
      const reason = result.reason;
      return {
        ok: false,
        reason:
          reason === "invalid_url" || reason === "rate_limited" || reason === "busy"
            ? reason
            : "unavailable",
      };
    }
    if (
      !Number.isSafeInteger(result.findingCount) ||
      result.findingCount < 0 ||
      !Number.isFinite(result.observedAt.getTime())
    ) {
      return { ok: false, reason: "unavailable" };
    }
    return {
      ok: true,
      details: result.findingCount === 0 ? "no_findings" : "some_findings",
      observedAt: result.observedAt.toISOString(),
    };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
