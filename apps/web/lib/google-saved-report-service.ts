import { readCookie, type AuthService } from "@seo-geo/auth";
import { isFlagEnabled } from "@seo-geo/core/flags";
import { readCurrentGoogleDailyReport } from "@seo-geo/db";
import { isUuid, withMember } from "@seo-geo/tenancy";
import type pg from "pg";

interface Options {
  pool: pg.Pool;
  auth: Pick<AuthService, "validateSession">;
  enabled?: (provider: "gsc" | "ga4") => boolean;
}
interface Input {
  workspaceId: string;
  siteId: string;
  provider: string;
  from: string;
  through: string;
}
/** Unmounted, cookie-authenticated reader of saved aggregates. No credentials or provider transport. */
export function createGoogleSavedReportService(options: Options) {
  return async (request: Request, input: Input) => {
    const { workspaceId, siteId, provider, from, through } = input;
    if (provider !== "gsc" && provider !== "ga4") return { status: "unavailable" } as const;
    if (!(
      options.enabled?.(provider) ?? isFlagEnabled(provider === "gsc" ? "gscConnect" : "ga4Connect")
    ))
      return { status: "disabled" } as const;
    if (!isUuid(workspaceId) || !isUuid(siteId)) return { status: "unavailable" } as const;
    try {
      const token = readCookie(request.headers.get("cookie"), "__Host-session");
      const session = token === undefined ? null : await options.auth.validateSession(token);
      if (!session?.emailVerified) return { status: "unavailable" } as const;
      const result = await withMember(options.pool, session.userId, workspaceId, "viewer", (db) =>
        readCurrentGoogleDailyReport(db, {
          workspaceId,
          siteId,
          provider,
          sessionId: session.sessionId,
          from,
          through,
        }),
      );
      if (result.status !== "available") return result;
      return {
        status: "available",
        provider,
        timezone: result.timezone,
        quality: result.quality,
        rows: result.rows.map(({ day, primary, keyEvents }) =>
          provider === "gsc" ? { day, clicks: primary } : { day, sessions: primary, keyEvents },
        ),
      } as const;
    } catch {
      return { status: "unavailable" } as const;
    }
  };
}
