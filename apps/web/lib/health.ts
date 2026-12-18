import type { Logger } from "@seo-geo/core";

const NO_STORE = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

function json(status: number, body: Record<string, string>): Response {
  return new Response(JSON.stringify(body), { status, headers: NO_STORE });
}

/** Liveness: the process answers. It never touches the database, so a slow DB cannot restart the app. */
export function healthz(): Response {
  return json(200, { status: "ok" });
}

/**
 * Readiness: the process can reach its database. Any failure or a ping slower than the timeout is
 * 503 with a fixed body. Only a fixed outcome code goes to the log, never the probe error.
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
    log.error("readiness check failed", { reason: outcome });
    return json(503, { status: "unavailable" });
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
