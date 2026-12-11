import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import { readAuditHistoryFixture as read } from "./sv-audit-history.js";
import { createMigratedDatabase, inTenant, startTestCluster, withClient } from "./test-db.js";

it("returns only stored complete snapshots for an active member and verified site", async () => {
  const cluster = await startTestCluster();
  try {
    const db = await createMigratedDatabase(cluster);
    try {
      const userId = randomUUID();
      const workspaceId = randomUUID();
      const other = randomUUID();
      const siteId = randomUUID();
      const pending = randomUUID();
      const otherSite = randomUUID();
      const snapshotId = randomUUID();
      const otherSnapshotId = randomUUID();
      await withClient(db.admin, async (c) => {
        await c.query("insert into users (id,email) values ($1,'audit-history@example.test')", [
          userId,
        ]);
        await c.query(
          "insert into workspaces (id,name,slug,created_by) values ($1,'One','hist-a',$3),($2,'Two','hist-b',$3)",
          [workspaceId, other, userId],
        );
        await c.query(
          "insert into memberships (workspace_id,user_id,role) values ($1,$3,'owner'),($2,$3,'owner')",
          [workspaceId, other, userId],
        );
        await c.query(
          "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,'history.test','A','verified',now(),$3),($4,$5,'history.test','Pending','pending',null,$3),($6,$5,'different.test','B','verified',now(),$3)",
          [siteId, workspaceId, userId, pending, other, otherSite],
        );
        await c.query(
          "insert into sv_audit_runs (id,workspace_id,site_id,created_at) values ($1,$2,$3,'2024-02-29T00:00Z'),($4,$5,$6,'2024-02-29T00:00Z')",
          [snapshotId, workspaceId, siteId, otherSnapshotId, other, otherSite],
        );
        await c.query(
          "update sv_audit_runs set status='running', started_at='2024-02-29T03:00Z' where id in ($1,$2)",
          [snapshotId, otherSnapshotId],
        );
        await c.query(
          "update sv_audit_runs set status='completed', finished_at='2024-02-29T23:59:59Z' where id in ($1,$2)",
          [snapshotId, otherSnapshotId],
        );
        await c.query("insert into sv_audit_runs (workspace_id,site_id) values ($1,$2)", [
          workspaceId,
          siteId,
        ]);
      });
      const get = (
        active: { workspaceId: string; userId?: string },
        site = { workspaceId, siteId },
      ) =>
        withClient(db.user, (c) =>
          inTenant(c, active, () =>
            read(c, { ...site, from: "2024-02-29", through: "2024-02-29" }),
          ),
        );
      await expect(get({ workspaceId, userId })).resolves.toEqual({
        status: "available",
        sourceTimezone: "UTC",
        rows: [{ snapshotId, sourceDate: "2024-02-29", pagesFound: 0 }],
      });
      await expect(get({ workspaceId })).resolves.toEqual({ status: "not_observed" });
      await expect(get({ workspaceId: other, userId })).resolves.toEqual({
        status: "not_observed",
      });
      await expect(
        get({ workspaceId: other, userId }, { workspaceId: other, siteId: pending }),
      ).resolves.toEqual({ status: "not_observed" });
      await expect(
        get({ workspaceId: other, userId }, { workspaceId: other, siteId: otherSite }),
      ).resolves.toMatchObject({ status: "available", rows: [{ snapshotId: otherSnapshotId }] });
    } finally {
      await db.drop();
    }
  } finally {
    await cluster.stop();
  }
}, 120_000);
