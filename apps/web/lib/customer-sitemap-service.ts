import { createHash } from "node:crypto";
import { readCookie, type AuthService } from "@seo-geo/auth";
import { buildCustomerSitemapFixture } from "@seo-geo/core/customer-sitemap";
import { getSite } from "@seo-geo/db/sites";
import { isUuid, withMember } from "@seo-geo/tenancy";
import type pg from "pg";

interface Options {
  pool: pg.Pool;
  auth: Pick<AuthService, "validateSession">;
  enabledForTests?: () => boolean;
}
interface Input {
  workspaceId: string;
  siteId: string;
  urls: unknown;
  reviewed: unknown;
}

/** Dormant manual-input path. Never treats client data as audit evidence and never writes or fetches. */
export function createCustomerSitemapService({ pool, auth, enabledForTests }: Options) {
  async function build(request: Request, input: Input) {
    const unavailable = { status: "unavailable" } as const;
    const { workspaceId, siteId, urls, reviewed } = input;
    try {
      if (enabledForTests?.() !== true) return { status: "disabled" } as const;
      if (!isUuid(workspaceId) || !isUuid(siteId)) return unavailable;
      const token = readCookie(request.headers.get("cookie"), "__Host-session");
      const session = token ? await auth.validateSession(token) : null;
      if (!session?.emailVerified) return unavailable;
      return await withMember(pool, session.userId, workspaceId, "viewer", async (db) => {
        const site = await getSite(db, workspaceId, siteId);
        if (site?.status !== "verified" || site.archivedAt !== null || site.verifiedAt === null)
          return unavailable;
        if (reviewed !== true) return { status: "review_required" } as const;
        if (!Array.isArray(urls)) return { status: "invalid_input" } as const;
        if (urls.length > 1000) return { status: "over_limit" } as const;
        const candidates = [];
        for (const url of urls as unknown[]) {
          if (typeof url !== "string" || url.length > 2048)
            return { status: "invalid_input" } as const;
          candidates.push({
            url,
            evidence: { source: "import", reviewedAndIntended: true },
          } as const);
        }
        const result = buildCustomerSitemapFixture({ verifiedHost: site.domain, candidates });
        if (result.status !== "ready") return result;
        // The digest binds a user's exact review to this session and site. It is not a credential.
        const review = createHash("sha256")
          .update(
            JSON.stringify([session.sessionId, workspaceId, siteId, site.domain, urls, result.xml]),
          )
          .digest("hex");
        return { ...result, review };
      });
    } catch {
      return unavailable;
    }
  }
  return {
    async preview(request: Request, input: Input) {
      const result = await build(request, input);
      if (result.status !== "ready") return result;
      return {
        status: "ready_for_review",
        preview: result.preview,
        review: result.review,
      } as const;
    },
    async download(request: Request, input: Input, confirmation: unknown) {
      const result = await build(request, input);
      if (result.status !== "ready") return result;
      if (typeof confirmation !== "string" || confirmation !== result.review)
        return { status: "confirmation_required" } as const;
      return {
        status: "download_ready",
        xml: result.xml,
        filename: result.filename,
        contentType: result.contentType,
        submission: result.submission,
      } as const;
    },
  };
}
