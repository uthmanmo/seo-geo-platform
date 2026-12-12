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

import { fulfillGscReportFixture } from "./gsc-report-fulfillment.fixture.ts";

it.each(["ga4", "gsc"] as const)(
  "validates %s fixtures, saves only once, reads only the current tenant and rejects late writes",
  async (provider) => {
    const cluster = await startTestCluster();
    try {
      const db = await createMigratedDatabase(cluster);
      try {
        const [userId, workspaceId, siteId, sessionId, other, otherSite] = Array.from(
          { length: 6 },
          () => randomUUID(),
        ) as [string, string, string, string, string, string];
        const scope = { workspaceId, siteId };

        const host = "same.test";
        const origin = `https://${host}`;
        const property = provider === "ga4" ? "properties/123" : `sc-domain:${host}`;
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
            "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$2,'google-journey-fixture',now()+interval '1 hour')",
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
               from sv_google_connections where workspace_id=$1 and site_id=$2 and provider=$3 and status='connected'`,
              [requested.workspaceId, requested.siteId, provider],
            );
            const row = rows[0];
            return row ? { ...requested, ...row, provider, status: "connected" } : null;
          });
        const dates = { from: "2024-02-28", through: "2024-02-29" };
        const ga4Fixture = () =>
          fulfillGa4ReportFixture(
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
        const gscFixture = () =>
          fulfillGscReportFixture(
            {
              current,
              read: () =>
                Promise.resolve({
                  responseAggregationType: "byPage",
                  rows: [{ keys: ["2024-02-29"], clicks: 0 }],
                }),
            },
            { ...scope, ...dates },
          );
        const result = await (provider === "ga4" ? ga4Fixture() : gscFixture());
        expect(result).toMatchObject(
          provider === "ga4"
            ? { status: "validated", flags: ["thresholded", "missing_days"] }
            : { status: "validated" },
        );
        if (result.status !== "validated") throw new Error("expected a validated report fixture");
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
          timezone: provider === "ga4" ? "Asia/Riyadh" : "America/Los_Angeles",
          rows: [{ day: "2024-02-29", primary: 0, keyEvents: provider === "ga4" ? 0.5 : null }],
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
              { ...binding, property: provider === "ga4" ? "properties/456" : `${origin}/` },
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
  },
  120_000,
);
