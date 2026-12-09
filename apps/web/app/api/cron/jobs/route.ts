import { connection } from "next/server";
import { loadEnv } from "@seo-geo/core";
import { createBoss } from "@seo-geo/jobs";
import { authorizeCron, runCron } from "../../../../lib/cron-jobs";
import { getPool } from "../../../../lib/db-pool";
import { logger } from "../../../../lib/logger";

// Vercel function limit for the scheduled drain (seconds). The drain stops starting batches at 240 s.
export const maxDuration = 300;

const NO_STORE = { "Cache-Control": "no-store", "Content-Type": "application/json" } as const;

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: NO_STORE });
}

/** Scheduled drain. Closed unless CRON_SECRET is set (24+ characters) and sent as a bearer token. */
export async function GET(request: Request): Promise<Response> {
  await connection();
  const auth = authorizeCron(request.headers.get("authorization"));
  if (auth === "not-configured") return json(503, { status: "not configured" });
  if (auth === "unauthorized") return json(401, { status: "unauthorized" });
  const boss = createBoss(
    { connectionString: loadEnv().DATABASE_URL, max: 2 },
    { supervise: false },
  );
  boss.on("error", () => undefined);
  try {
    await boss.start();
    const result = await runCron(boss, getPool());
    return json(200, { status: "ok", ...result });
  } catch (error) {
    // Name and code only: the driver message can carry a connection string.
    const e = error as { name?: unknown; code?: unknown };
    logger.error("cron drain failed", {
      name: typeof e.name === "string" ? e.name : "Error",
      code: typeof e.code === "string" ? e.code : "none",
    });
    return json(500, { status: "error" });
  } finally {
    await boss.stop({ graceful: true, close: true }).catch(() => undefined);
  }
}
