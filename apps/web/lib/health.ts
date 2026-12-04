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
 * 503 with a fixed body. The reason goes to the (redacted) log, never to the caller.
 */
export async function readyz(
  ping: () => Promise<void>,
  log: Logger,
  timeoutMs = 2000,
): Promise<Response> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      ping(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error("database ping timed out"));
        }, timeoutMs);
      }),
    ]);
    return json(200, { status: "ready" });
  } catch (error) {
    log.error("readiness check failed", { error });
    return json(503, { status: "unavailable" });
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
