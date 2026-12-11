import { randomUUID } from "node:crypto";
import {
  markGoogleDisconnected,
  readCurrentGoogleDailyReport,
  storeGoogleSelection,
} from "@seo-geo/db";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
} from "@seo-geo/db/test-db";
import { it, expect } from "vitest";
import { writeGoogleSnapshotFixture } from "../../db/src/google-snapshot-writer.fixture.js";
import { fulfillGa4ReportFixture } from "./google-report-fulfillment.fixture.ts";

it("validates GA4 fixtures, saves only once, reads only the current tenant and rejects late writes", async () => {
  const cluster = await startTestCluster();
  try {
    const db = await createMigratedDatabase(cluster);
    try {
      const [userId, workspaceId, siteId, sessionId, other, otherSite] = Array.from(
        { length: 6 },
        () => randomUUID(),
      ) as [string, string, string, string, string, string];
      const scope = { workspaceId, siteId };
      const provider = "ga4" as const;
      const property = "properties/123";
      const host = "same.test";
      const origin = `https://${host}`;
      const binding = { ...scope, property, provider, origin, hostFilter: host };
      await withClient(db.admin, async (c) => {
        await c.query("insert into users (id,email) values ($1,'owner@example.test')", [userId]);
        await c.query(
          "insert into workspaces (id,name,slug,created_by) values ($1,'One','one',$3),($2,'Two','two',$3)",
          [workspaceId, other, userId],
        );
        await c.query(
          "insert into memberships (workspace_id,user_id,role) values ($1,$3,'owner'),($2,$3,'owner')",
          [workspaceId, other, userId],
        );
        await c.query(
          "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$2,'ga4-journey-fixture',now()+interval '1 hour')",
          [sessionId, userId],
        );
        await c.query(
          "insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by) values ($1,$2,$6,'Site','verified',now(),$3),($4,$5,$6,'Same host','pending',null,$3)",
          [siteId, workspaceId, userId, otherSite, other, host],
        );
      });
      await withClient(db.user, (c) =>
        inTenant(c, { userId, workspaceId }, () =>
          storeGoogleSelection(
            c,
            binding,
            0,
            userId,
            "enc:v1:11111111:opaque-fixture:opaque-token-blob",
            sessionId,
            Date.now() + 60_000,
          ),
        ),
      );
      const current: Parameters<typeof fulfillGa4ReportFixture>[0]["current"] = (requested) =>
        withClient(db.admin, async (c) => {
          const { rows } = await c.query<{
            revision: number;
            property: string;
            origin: string;
            verifiedHost: string;
          }>(
            `select revision, property_ref as property, origin, host_filter as "verifiedHost"
               from sv_google_connections where workspace_id=$1 and site_id=$2 and provider='ga4' and status='connected'`,
            [requested.workspaceId, requested.siteId],
          );
          const row = rows[0];
          return row ? { ...requested, ...row, provider, status: "connected" } : null;
        });
      const dates = { from: "2024-02-28", through: "2024-02-29" };
      const result = await fulfillGa4ReportFixture(
        {
          current,
          read: () =>
            Promise.resolve({
              dimensionHeaders: [{ name: "date" }],
              metricHeaders: [{ name: "sessions" }, { name: "keyEvents" }],
              rowCount: 1,
              metadata: { timeZone: "Asia/Riyadh", subjectToThresholding: true },
              rows: [
                {
                  dimensionValues: [{ value: "20240229" }],
                  metricValues: [{ value: "0" }, { value: "0.5" }],
                },
              ],
            }),
        },
        { ...scope, ...dates },
      );
      expect(result).toMatchObject({ status: "validated", flags: ["thresholded", "missing_days"] });
      if (result.status !== "validated") throw new Error("expected validated GA4 report fixture");
      const { candidate } = result;
      const read = (activeWorkspaceId: string, reportScope = scope) =>
        withClient(db.user, (c) =>
          inTenant(c, { workspaceId: activeWorkspaceId, userId }, () =>
            readCurrentGoogleDailyReport(c, { ...reportScope, ...dates, provider, sessionId }),
          ),
        );
      await expect(read(workspaceId)).resolves.toEqual({ status: "no_data" });
      await expect(writeGoogleSnapshotFixture(db, candidate)).resolves.toEqual({
        status: "accepted",
        inserted: 1,
      });
      await expect(writeGoogleSnapshotFixture(db, candidate)).resolves.toEqual({
        status: "accepted",
        inserted: 0,
      });
      await expect(read(workspaceId)).resolves.toEqual({
        status: "available",
        quality: "partial",
        timezone: "Asia/Riyadh",
        rows: [{ day: "2024-02-29", primary: 0, keyEvents: 0.5 }],
      });
      await expect(read(other)).resolves.toEqual({ status: "unavailable" });
      await expect(read(other, { workspaceId: other, siteId: otherSite })).resolves.toEqual({
        status: "unavailable",
      });
      await withClient(db.user, (c) =>
        inTenant(c, { userId, workspaceId }, () =>
          markGoogleDisconnected(c, binding, 1, userId, sessionId),
        ),
      );
      await expect(writeGoogleSnapshotFixture(db, candidate)).resolves.toEqual({
        status: "stale_binding",
      });
      await expect(read(workspaceId)).resolves.toEqual({ status: "unavailable" });
      const reselected = await withClient(db.user, (c) =>
        inTenant(c, { userId, workspaceId }, () =>
          storeGoogleSelection(
            c,
            { ...binding, property: "properties/456" },
            2,
            userId,
            "enc:v1:11111111:opaque-fixture:opaque-token-blob",
            sessionId,
            Date.now() + 60_000,
          ),
        ),
      );
      expect(reselected).toBe(3);
      await expect(writeGoogleSnapshotFixture(db, candidate)).resolves.toEqual({
        status: "stale_binding",
      });
      await expect(read(workspaceId)).resolves.toEqual({ status: "no_data" });
    } finally {
      await db.drop();
    }
  } finally {
    await cluster.stop();
  }
}, 120_000);
