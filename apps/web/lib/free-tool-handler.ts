// US-1.5: POST handler of the free public AI-readiness check. Anonymous, one page per call, behind
// FREE_TOOLS (flag off = 404). Order: flag, same origin, JSON body, URL validation, cache (a cached
// answer is free), per-client limit, global daily ceiling, crawler identity, the check, store.
// Every refusal is a short code; no fetch detail or address ever reaches the answer.
import {
  checkAiReadiness,
  FreeToolError,
  normalizeToolUrl,
  type FreeToolOutcome,
} from "@seo-geo/core/free-tool";
import type { PageFetcher } from "@seo-geo/core/audit-runner";

export const CACHE_MAX_AGE_MS = 3_600_000;
const MAX_BODY_BYTES = 4096;
const HEADERS = { "cache-control": "no-store", "content-type": "application/json; charset=utf-8" };

export interface FreeToolHandlerDeps {
  enabled: boolean;
  appOrigin: string;
  now(): Date;
  /** Stable, non-reversible key for the caller (a keyed hash of the address). Null: unknown caller. */
  clientKey(request: Request): string | null;
  /** The cached outcome for a normalized URL when it is younger than CACHE_MAX_AGE_MS. */
  cached(normalizedUrl: string): Promise<FreeToolOutcome | null>;
  store(normalizedUrl: string, outcome: FreeToolOutcome): Promise<void>;
  /** True when within the limit; false when over it or the counter cannot be read. */
  withinClientLimit(key: string): Promise<boolean>;
  withinGlobalLimit(): Promise<boolean>;
  /** The page fetcher with the crawler identity, or null when the identity is not configured. */
  fetcher(): PageFetcher | null;
  logFailure?(name: string): void;
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

export async function handleFreeToolCheck(
  request: Request,
  deps: FreeToolHandlerDeps,
): Promise<Response> {
  if (!deps.enabled) return json(404, { code: "not_found" });
  if (request.headers.get("origin") !== deps.appOrigin) return json(403, { code: "forbidden" });
  if (!(request.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json")) {
    return json(415, { code: "validation" });
  }
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json(400, { code: "validation" });
  }
  if (raw.length > MAX_BODY_BYTES) return json(413, { code: "validation" });
  let input: unknown;
  try {
    const body: unknown = JSON.parse(raw);
    input = typeof body === "object" && body !== null ? (body as { url?: unknown }).url : undefined;
  } catch {
    return json(400, { code: "validation" });
  }
  if (typeof input !== "string") return json(400, { code: "validation" });
  const url = normalizeToolUrl(input);
  if (url === null) return json(400, { code: "invalid_url" });

  try {
    const hit = await deps.cached(url);
    if (hit !== null) return json(200, { result: hit, cached: true });
  } catch (error) {
    deps.logFailure?.(error instanceof Error ? error.name : "unknown");
  }

  const key = deps.clientKey(request);
  if (key === null || !(await deps.withinClientLimit(key)))
    return json(429, { code: "rate_limited" });
  if (!(await deps.withinGlobalLimit())) return json(503, { code: "busy" });
  const fetchPage = deps.fetcher();
  if (fetchPage === null) return json(503, { code: "unavailable" });

  let outcome: FreeToolOutcome;
  try {
    outcome = await checkAiReadiness(url, fetchPage, () => deps.now());
  } catch (error) {
    if (error instanceof FreeToolError) {
      return json(error.code === "invalid_url" ? 400 : 422, { code: error.code });
    }
    deps.logFailure?.(error instanceof Error ? error.name : "unknown");
    return json(500, { code: "error" });
  }
  try {
    await deps.store(url, outcome);
  } catch (error) {
    deps.logFailure?.(error instanceof Error ? error.name : "unknown");
  }
  return json(200, { result: outcome, cached: false });
}
