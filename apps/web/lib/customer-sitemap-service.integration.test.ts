// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createMigratedDatabase, startTestCluster, withClient } from "@seo-geo/db/test-db";
import pg from "pg";
import { expect, it, vi } from "vitest";
import { createCustomerSitemapService as createService } from "./customer-sitemap-service";

it("rechecks tenant, site and confirmation separately before returning a sitemap download", async () => {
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
          urls: ["https://example.test/", "https://other.test/"],
          reviewed: true,
        };
        const unavailable = { status: "unavailable" };
        const disabled = createService({ pool, auth: { validateSession } });
        await expect(disabled.preview(request, input)).resolves.toEqual({ status: "disabled" });
        expect(validateSession).not.toHaveBeenCalled();
        const service = createService({
          pool,
          auth: { validateSession },
          enabledForTests: () => true,
        });
        await expect(
          service.preview(request, { ...input, workspaceId: other, siteId: otherSite }),
        ).resolves.toEqual(unavailable);
        await expect(service.preview(request, { ...input, siteId: pending })).resolves.toEqual(
          unavailable,
        );
        await expect(service.preview(request, { ...input, reviewed: "true" })).resolves.toEqual({
          status: "review_required",
        });
        await expect(
          service.preview(request, {
            ...input,
            urls: [{ url: "https://example.test/", source: "audit" }],
          }),
        ).resolves.toEqual({ status: "invalid_input" });
        const p = await service.preview(request, input);
        expect(p).toMatchObject({
          status: "ready_for_review",
          preview: {
            total: 1,
            excluded: { invalid_url: 1 },
            items: [{ source: "unverified_import", lastmod: null }],
          },
        });
        if (p.status !== "ready_for_review") throw new Error(p.status);
        expect(p).not.toHaveProperty("xml");
        await expect(
          service.download(request, { ...input, urls: ["https://example.test/new"] }, p.review),
        ).resolves.toEqual({ status: "confirmation_required" });
        validateSession.mockResolvedValueOnce({
          userId: buyer,
          sessionId: randomUUID(),
          locale: "en",
          emailVerified: true,
        });
        await expect(service.download(request, input, p.review)).resolves.toEqual({
          status: "confirmation_required",
        });
        const downloaded = await service.download(request, input, p.review);
        expect(downloaded).toMatchObject({
          status: "download_ready",
          filename: "sitemap.xml",
          submission: "manual_only",
        });
        if (downloaded.status !== "download_ready") throw new Error(downloaded.status);
        expect(downloaded.xml).toContain("https://example.test/");
        expect(downloaded.xml).not.toContain("https://other.test/");
        await withClient(db.admin, async (c) => {
          await c.query("update sv_sites set status='archived',archived_at=now() where id=$1", [
            siteId,
          ]);
        });
        await expect(service.download(request, input, p.review)).resolves.toEqual(unavailable);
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
