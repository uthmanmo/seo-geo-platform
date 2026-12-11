// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createMigratedDatabase, startTestCluster, withClient } from "@seo-geo/db/test-db";
import pg from "pg";
import { expect, it, vi } from "vitest";
import { createSchemaPreviewService as createService } from "./schema-preview-service";

it("keeps the unmounted schema preview disabled and checks real tenant/site isolation with database fixtures", async () => {
  const cluster = await startTestCluster();
  try {
    const db = await createMigratedDatabase(cluster);
    try {
      const [workspaceId, siteId, buyer, other, otherSite, pending, stranger] = Array.from(
        { length: 7 },
        () => randomUUID(),
      ) as [string, string, string, string, string, string, string];
      await withClient(db.admin, async (c) => {
        await c.query(
          "insert into users(id,email) values($1,'schema@example.test'),($2,'stranger@example.test')",
          [buyer, stranger],
        );
        await c.query(
          "insert into workspaces(id,name,slug,created_by) values($1,'One','schema-a',$3),($2,'Two','schema-b',$4)",
          [workspaceId, other, buyer, stranger],
        );
        await c.query(
          "insert into memberships(workspace_id,user_id,role) values($1,$2,'viewer'),($3,$4,'owner')",
          [workspaceId, buyer, other, stranger],
        );
        await c.query(
          "insert into sv_sites(id,workspace_id,domain,display_name,status,verified_at,created_by) values($1,$2,'example.test','One','verified',now(),$3),($4,$5,'other.test','Other','verified',now(),$6),($7,$2,'pending.test','Pending','pending',null,$3)",
          [siteId, workspaceId, buyer, otherSite, other, stranger, pending],
        );
      });
      const pool = new pg.Pool({ ...db.user, max: 1 });
      try {
        type Validate = Parameters<typeof createService>[0]["auth"]["validateSession"];
        const sessionId = randomUUID();
        const validateSession = vi
          .fn<Validate>()
          .mockResolvedValue({ userId: buyer, sessionId, locale: "ar", emailVerified: true });
        const request = new Request("https://rasad.example.test/internal-test", {
          headers: { cookie: "__Host-session=synthetic-session" },
        });
        const input = {
          workspaceId,
          siteId,
          page: "https://example.test/",
          confirmedVisibleContent: true,
          facts: { kind: "Organization", name: "شركة الاختبار", url: "https://example.test/" },
        };
        await expect(
          createService({ pool, auth: { validateSession } })(request, input),
        ).resolves.toEqual({ status: "disabled" });
        expect(validateSession).not.toHaveBeenCalled();
        const call = createService({
          pool,
          auth: { validateSession },
          enabledForTests: () => true,
        });
        const unavailable = { status: "unavailable" };
        await expect(call(new Request(request.url), input)).resolves.toEqual(unavailable);
        await expect(
          call(request, { ...input, workspaceId: other, siteId: otherSite }),
        ).resolves.toEqual(unavailable);
        await expect(call(request, { ...input, siteId: otherSite })).resolves.toEqual(unavailable);
        await expect(call(request, { ...input, siteId: pending })).resolves.toEqual(unavailable);
        await expect(call(request, { ...input, confirmedVisibleContent: false })).resolves.toEqual({
          status: "confirmation_required",
        });
        await expect(call(request, { ...input, page: "https://other.test/" })).resolves.toEqual({
          status: "invalid_facts",
        });
        const ready = await call(request, input);
        expect(ready).toMatchObject({
          status: "ready",
          duplicateEvidence: "unavailable",
          google: { status: "eligibility_not_assessed" },
        });
        if (ready.status !== "ready") throw new Error(ready.status);
        expect(JSON.parse(ready.previewText) as unknown).toMatchObject({
          "@type": "Organization",
          name: "شركة الاختبار",
          url: "https://example.test/",
        });
        validateSession.mockResolvedValueOnce({
          userId: buyer,
          sessionId,
          locale: "ar",
          emailVerified: false,
        });
        await expect(call(request, input)).resolves.toEqual(unavailable);
      } finally {
        await pool.end();
      }
    } finally {
      await db.drop();
    }
  } finally {
    await cluster.stop();
  }
}, 120_000);
