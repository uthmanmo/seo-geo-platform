import type { TestDatabase } from "./test-db.js";
import { withClient } from "./test-db.js";

type Provider = "gsc" | "ga4";
interface Row {
  day: string;
  quality: "complete" | "partial";
  clicks?: number | null;
  sessions?: number | null;
  keyEvents?: number | null;
}
interface Candidate {
  status: "candidate";
  workspaceId: string;
  siteId: string;
  provider: Provider;
  revision: number;
  property: string;
  filter: { kind: string; value: string };
  timezone: string;
  rows: readonly Row[];
}

/** Isolated fixture harness only: not exported by the package and never run by application code. */
export function writeGoogleSnapshotFixture(db: TestDatabase, candidate: Candidate) {
  if (!/^t_[a-f0-9]{12}$/.test(db.name) || db.admin.database !== db.name)
    throw new Error("isolated fixture database required");
  return withClient(db.admin, async (client) => {
    const { workspaceId, siteId, provider, revision, property, filter, timezone, rows } = candidate;
    const scope = [workspaceId, siteId];
    await client.query("begin");
    try {
      // Lock in the same order as connect/disconnect. Match the trusted binding while locked.
      const site = (
        await client.query<{ host: string }>(
          `select domain::text as host from sv_sites where workspace_id=$1 and id=$2
           and status='verified' and archived_at is null for no key update`,
          scope,
        )
      ).rows[0];
      const expectedKind = provider === "gsc" ? "gsc_origin_page_prefix" : "ga4_exact_organic_host";
      const origin = `https://${site?.host ?? ""}`;
      if (
        site === undefined ||
        filter.kind !== expectedKind ||
        filter.value !== (provider === "gsc" ? `${origin}/` : site.host)
      ) {
        await client.query("rollback");
        return { status: "stale_binding" } as const;
      }
      const { rowCount } = await client.query(
        `select 1 from sv_google_connections where workspace_id=$1 and site_id=$2 and provider=$3
          and revision=$4 and property_ref=$5 and origin=$6 and host_filter=$7 and status='connected'
          for no key update`,
        [...scope, provider, revision, property, origin, site.host],
      );
      if (rowCount !== 1) {
        await client.query("rollback");
        return { status: "stale_binding" } as const;
      }
      let inserted = 0;
      for (const row of rows) {
        const values = [
          ...scope,
          provider,
          revision,
          row.day,
          timezone,
          property,
          origin,
          site.host,
          filter.kind,
          row.clicks ?? null,
          row.sessions ?? null,
          row.keyEvents ?? null,
          row.quality,
        ];
        const landed = await client.query(
          `insert into sv_google_daily_reports
           (workspace_id,site_id,provider,connection_revision,report_day,source_timezone,source_property,site_origin,site_host,filter_kind,clicks,sessions,key_events,quality,observed_at)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,clock_timestamp())
           on conflict (workspace_id,site_id,provider,connection_revision,report_day) do nothing returning 1`,
          values,
        );
        if (landed.rowCount === 1) {
          inserted++;
          continue;
        }
        const equal = await client.query(
          `select 1 from sv_google_daily_reports where workspace_id=$1 and site_id=$2 and provider=$3
            and connection_revision=$4 and report_day=$5 and source_timezone=$6 and source_property=$7
            and site_origin=$8 and site_host=$9 and filter_kind=$10 and clicks is not distinct from $11
            and sessions is not distinct from $12 and key_events is not distinct from $13 and quality=$14`,
          values,
        );
        if (equal.rowCount !== 1) {
          await client.query("rollback");
          return { status: "conflict" } as const;
        }
      }
      await client.query("commit");
      return { status: "accepted", inserted } as const;
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  });
}
