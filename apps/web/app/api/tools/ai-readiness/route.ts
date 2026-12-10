import { createHmac } from "node:crypto";
import { loadEnv, isFlagEnabled } from "@seo-geo/core";
import { safeFetchPage } from "@seo-geo/core/audit-runner";
import { freeToolUrlHash, latestFreeToolRun, recordFreeToolRun } from "@seo-geo/db/sites";
import { crawlerInfo } from "../../../../lib/crawler-info";
import { getPool } from "../../../../lib/db-pool";
import { CACHE_MAX_AGE_MS, handleFreeToolCheck } from "../../../../lib/free-tool-handler";
import { logger } from "../../../../lib/logger";
import { RULES, withinLimit } from "../../../../lib/rate-limits";

const FETCH_TIMEOUT_MS = 10_000;
const FETCH_MAX_BYTES = 2_000_000;

export async function POST(request: Request): Promise<Response> {
  const env = loadEnv();
  return handleFreeToolCheck(request, {
    enabled: isFlagEnabled("freeTools"),
    appOrigin: new URL(env.APP_URL).origin,
    now: () => new Date(),
    // The address is only ever stored as a keyed hash, inside the rate limiter's counter key.
    clientKey: (req) => {
      const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
      if (ip === undefined || ip === "") return null;
      return createHmac("sha256", env.AUTH_SECRET).update(ip).digest("hex").slice(0, 32);
    },
    cached: async (url) => {
      const run = await latestFreeToolRun(getPool(), freeToolUrlHash(url));
      if (run === null || Date.now() - run.createdAt.getTime() > CACHE_MAX_AGE_MS) return null;
      return run.result;
    },
    store: async (url, outcome) => {
      await recordFreeToolRun(getPool(), {
        urlHash: freeToolUrlHash(url),
        url,
        result: outcome,
      });
    },
    withinClientLimit: (key) => withinLimit(RULES.freeToolClient, key),
    withinGlobalLimit: () => withinLimit(RULES.freeToolGlobal, "all"),
    fetcher: () => {
      const ua = crawlerInfo().userAgent;
      if (ua === null) return null;
      return safeFetchPage({
        userAgent: ua,
        maxBytes: FETCH_MAX_BYTES,
        timeoutMs: FETCH_TIMEOUT_MS,
      });
    },
    logFailure: (name) => {
      logger.error("free_tool.failed", { error: name });
    },
  });
}
