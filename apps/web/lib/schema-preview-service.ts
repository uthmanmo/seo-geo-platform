import { readCookie, type AuthService } from "@seo-geo/auth";
import { buildSchemaFixture } from "@seo-geo/core/schema-preview";
import { getSite } from "@seo-geo/db/sites";
import { isUuid, withMember } from "@seo-geo/tenancy";
import type pg from "pg";

interface PreviewInput {
  workspaceId: string;
  siteId: string;
  page: string;
  confirmedVisibleContent: unknown;
  facts: unknown;
}
interface Options {
  pool: pg.Pool;
  auth: Pick<AuthService, "validateSession">;
  /** Test-only opt-in. There is no application caller or flag yet. */
  enabledForTests?: () => boolean;
}

/** Unmounted. No fetch, draft persistence, or page edits. Never trust a client-supplied host or duplicate claim. */
export function createSchemaPreviewService({ pool, auth, enabledForTests }: Options) {
  return async (request: Request, input: PreviewInput) => {
    const unavailable = { status: "unavailable" } as const;
    const { workspaceId, siteId, page, facts, confirmedVisibleContent } = input;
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
        const preview = buildSchemaFixture({
          verifiedHost: site.domain,
          page,
          facts,
          matchesVisibleContent: confirmedVisibleContent === true,
        });
        // The audit store does not yet provide an exact page/type lookup. Do not claim duplicate status.
        if (preview.status !== "ready") return preview;
        return {
          status: "ready",
          ruleVersion: preview.ruleVersion,
          previewText: preview.json,
          validation: preview.vocabulary,
          google: preview.google,
          duplicateEvidence: "unavailable",
        } as const;
      });
    } catch {
      return unavailable;
    }
  };
}
