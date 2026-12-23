import { randomUUID } from "node:crypto";
import type { Logger } from "@seo-geo/core";

const NO_STORE = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

function json(status: number, body: Record<string, string>, requestId?: string): Response {
  const headers = requestId === undefined ? NO_STORE : { ...NO_STORE, "X-Request-Id": requestId };
  return new Response(JSON.stringify(body), { status, headers });
}

/** Liveness: the process answers. It never touches the database, so a slow DB cannot restart the app. */
export function healthz(): Response {
  return json(200, { status: "ok" });
}

/**
 * Readiness: the process can reach its database. Any failure or a ping slower than the timeout is
 * 503 with a fixed body and a server-generated reference header. The local log gets the same
 * reference and a fixed outcome code, never the probe error.
 */
export async function readyz(
  ping: () => Promise<void>,
  log: Logger,
  timeoutMs = 2000,
): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const outcome = await Promise.race([
      Promise.resolve()
        .then(ping)
        .then(
          () => "ready" as const,
          () => "probe_failed" as const,
        ),
      new Promise<"probe_timeout">((resolve) => {
        timer = setTimeout(() => {
          resolve("probe_timeout");
        }, timeoutMs);
      }),
    ]);
    if (outcome === "ready") return json(200, { status: "ready" });
    const requestId = randomUUID();
    try {
      log.error("readiness check failed", { reason: outcome, request_id: requestId });
    } catch {
      // Loss of the local log sink cannot change the readiness response.
    }
    return json(503, { status: "unavailable" }, requestId);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
