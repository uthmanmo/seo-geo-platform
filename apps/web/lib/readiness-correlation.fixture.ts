import { randomUUID } from "node:crypto";
import { createLogger, type LogSink } from "@seo-geo/core";

/** Test-only response and log contract. No request object, ambient log context, or route. */
export async function correlatedReadinessFixture(
  check: () => Promise<void>,
  localSink: LogSink,
): Promise<Response> {
  const requestId = randomUUID();
  const headers = {
    "Cache-Control": "no-store",
    "Content-Type": "application/json",
    "X-Request-Id": requestId,
  };
  try {
    await check();
  } catch {
    // Do not rely on a deny list to scrub arbitrary DB messages or user inputs.
    createLogger({ sink: localSink }).error("readiness probe unavailable", {
      request_id: requestId,
    });
    return new Response(JSON.stringify({ status: "unavailable", request_id: requestId }), {
      status: 503,
      headers,
    });
  }
  return new Response(JSON.stringify({ status: "ready" }), { status: 200, headers });
}
