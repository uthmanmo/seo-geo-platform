import { randomUUID } from "node:crypto";
import { historyCoverageFixture } from "@seo-geo/core/history-coverage";
import { readCurrentGoogleDailyReport, storeGoogleSelection } from "@seo-geo/db";
import {
  createMigratedDatabase,
  inTenant,
  startTestCluster,
  withClient,
} from "@seo-geo/db/test-db";
import { expect, it } from "vitest";
import { writeGoogleSnapshotFixture } from "../../db/src/google-snapshot-writer.fixture.js";
import { readAuditHistoryFixture } from "../../db/src/sv-audit-history.js";

it("covers only the active tenant's own audit and GA4 lineage for the same window", async () => {
  const cluster = await startTestCluster();
  try {
    const db = await createMigratedDatabase(cluster);
    try {
      const [userId, workspaceId, other, siteId, otherSite, pendingSameHost, sessionId] =
        Array.from({ length: 7 }, () => randomUUID()) as [
          string,
          string,
          string,
          string,
          string,
          string,
          string,
        ];
      const window = { from: "2024-02-28", through: "2024-02-29" };
      await withClient(db.admin, async (c) => {
        await c.query("insert into users (id,email) values ($1,'history-coverage@example.test')", [
          userId,
        ]);
        await c.query(
          "insert into workspaces (id,name,slug,created_by) values ($1,'One','cov-a',$3),($2,'Two','cov-b',$3)",
          [workspaceId, other, userId],
        );
        await c.query(
          "insert into memberships (workspace_id,user_id,role) values ($1,$3,'owner'),($2,$3,'owner')",
          [workspaceId, other, userId],
        );
        await c.query(
          "insert into sessions (id,user_id,token_hash,expires_at) values ($1,$2,'history-coverage-fixture',now()+interval '1 hour')",
          [sessionId, userId],
        );
        await c.query(
          `insert into sv_sites (id,workspace_id,domain,display_name,status,verified_at,created_by)
           values ($1,$2,'history.test','A','verified',now(),$3),
                  ($4,$5,'different.test','B','verified',now(),$3),
                  ($6,$5,'history.test','Pending same host','pending',null,$3)`,
          [siteId, workspaceId, userId, otherSite, other, pendingSameHost],
        );
        // One active run per site: complete each run before queueing the next.
        for (const [ws, site, stamp] of [
          [workspaceId, siteId, "2024-02-28T09:00Z"],
          [workspaceId, siteId, "2024-02-29T22:00Z"],
          [other, otherSite, "2024-02-29T11:00Z"],
        ] as const) {
          await c.query(
            "insert into sv_audit_runs (id,workspace_id,site_id,created_at) values (gen_random_uuid(),$1,$2,$3)",
            [ws, site, stamp],
          );
          await c.query(
            "update sv_audit_runs set status='running', started_at=created_at + interval '30 minutes' where workspace_id=$1 and site_id=$2 and status='queued'",
            [ws, site],
          );
          await c.query(
            "update sv_audit_runs set status='completed', finished_at=started_at + interval '1 hour' where workspace_id=$1 and site_id=$2 and status='running'",
            [ws, site],
          );
        }
      });
      const binding = {
        workspaceId,
        siteId,
        property: "properties/123",
        provider: "ga4" as const,
        origin: "https://history.test",
        hostFilter: "history.test",
      };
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
      const connection = await withClient(db.admin, async (c) => {
        const { rows } = await c.query<{ revision: number; property: string }>(
          `select revision, property_ref as property from sv_google_connections
           where workspace_id=$1 and site_id=$2 and provider='ga4' and status='connected'`,
          [workspaceId, siteId],
        );
        return rows[0];
      });
      if (!connection) throw new Error("expected a seeded connection");
      expect(connection).toMatchObject({ property: "properties/123" });
      const ga4Filter = { kind: "ga4_exact_organic_host", value: "history.test" } as const;
      await expect(
        writeGoogleSnapshotFixture(db, {
          status: "candidate",
          workspaceId,
          siteId,
          provider: "ga4",
          revision: connection.revision,
          property: connection.property,
          filter: ga4Filter,
          timezone: "Asia/Riyadh",
          rows: [
            { day: "2024-02-28", quality: "complete", sessions: 0, keyEvents: 0 },
            { day: "2024-02-29", quality: "complete", sessions: 7, keyEvents: 2 },
          ],
        }),
      ).resolves.toEqual({ status: "accepted", inserted: 2 });

      const reads = (activeWorkspaceId: string, site: string) =>
        withClient(db.user, (c) =>
          inTenant(c, { workspaceId: activeWorkspaceId, userId }, async () => {
            const audit = await readAuditHistoryFixture(c, {
              workspaceId: activeWorkspaceId,
              siteId: site,
              ...window,
            });
            const google = await readCurrentGoogleDailyReport(c, {
              workspaceId: activeWorkspaceId,
              siteId: site,
              provider: "ga4",
              sessionId,
              ...window,
            });
            return { audit, google };
          }),
        );

      const toFacts = (
        tenant: string,
        site: string,
        read: Awaited<ReturnType<typeof reads>>,
        stored: { property: string; revision: number } | null,
      ) => {
        const { google } = read;
        return {
          scope: { workspaceId: tenant, siteId: site },
          window,
          audit:
            read.audit.status === "available"
              ? {
                  kind: "audit" as const,
                  workspaceId: tenant,
                  siteId: site,
                  timezone: "UTC" as const,
                  snapshots: read.audit.rows.map((row) => ({
                    day: row.sourceDate,
                    snapshotId: row.snapshotId,
                  })),
                }
              : {
                  kind: "audit" as const,
                  workspaceId: tenant,
                  siteId: site,
                  timezone: "UTC" as const,
                  snapshots: [],
                },
          google: {
            kind: "ga4" as const,
            workspaceId: tenant,
            siteId: site,
            connection: stored,
            sync: "idle" as const,
            ...(google.status === "available" && stored !== null
              ? {
                  timezone: google.timezone,
                  // The synthetic writer above pins the only report shape used in this test.
                  observed: { ...stored, reportShape: ga4Filter.kind },
                  days: google.rows.map((row) => ({
                    day: row.day,
                    quality: google.quality,
                    value: row.primary,
                  })),
                }
              : { days: [] }),
          },
        };
      };

      const own = await reads(workspaceId, siteId);
      expect(own.audit).toMatchObject({ status: "available", rows: { length: 2 } });
      expect(own.google).toMatchObject({ status: "available", quality: "complete" });
      const coverage = historyCoverageFixture(toFacts(workspaceId, siteId, own, connection));
      expect(coverage?.audit).toEqual({
        status: "ready",
        lineage: `${workspaceId}/${siteId}/audit/local`,
        requested: window,
        observedDays: 2,
        timezone: "UTC",
        earliestDay: "2024-02-28",
        latestDay: "2024-02-29",
      });
      // The measured zero on 2024-02-28 stays a valid observation, not a gap.
      expect(coverage?.google).toEqual({
        status: "ready",
        lineage: JSON.stringify([
          workspaceId,
          siteId,
          "ga4",
          "ga4_exact_organic_host",
          "properties/123",
          connection.revision,
        ]),
        requested: window,
        observedDays: 2,
        timezone: "Asia/Riyadh",
        earliestDay: "2024-02-28",
        latestDay: "2024-02-29",
      });

      // The other tenant covers only its own site: one snapshot, no connection, and
      // the same-domain pending site observes nothing.
      const foreign = await reads(other, otherSite);
      expect(foreign.audit).toMatchObject({ status: "available", rows: { length: 1 } });
      expect(foreign.google).toEqual({ status: "unavailable" });
      const foreignCoverage = historyCoverageFixture(toFacts(other, otherSite, foreign, null));
      expect(foreignCoverage?.audit).toMatchObject({
        status: "ready",
        lineage: `${other}/${otherSite}/audit/local`,
        observedDays: 1,
        earliestDay: "2024-02-29",
      });
      expect(foreignCoverage?.google).toMatchObject({ status: "no_connection" });
      const pending = await reads(other, pendingSameHost);
      expect(pending.audit).toEqual({ status: "not_observed" });
      expect(
        historyCoverageFixture(toFacts(other, pendingSameHost, pending, null))?.audit,
      ).toMatchObject({ status: "not_yet_observed", observedDays: 0 });

      // Facts carried into another tenant's scope fail closed instead of blending.
      const mixed = toFacts(workspaceId, siteId, own, connection);
      expect(
        historyCoverageFixture({
          scope: { workspaceId: other, siteId: otherSite },
          window,
          audit: mixed.audit,
          google: mixed.google,
        }),
      ).toBeNull();
      expect(
        historyCoverageFixture({
          ...mixed,
          audit: { ...mixed.audit, workspaceId: other },
        }),
      ).toBeNull();
    } finally {
      await db.drop();
    }
  } finally {
    await cluster.stop();
  }
}, 120_000);
