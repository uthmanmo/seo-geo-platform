// G2 (ADR-011 rule 1): mark finished audit runs that are past the retention age. Migration 0025.
// Marks only: nothing is deleted or changed. Job only (no user set).
import type { Queryable } from "./sv-usage.js";

/** Marks up to `limit` finished runs older than `ageDays` days; returns how many were newly marked. */
export async function markRetentionEligible(
  db: Queryable,
  ageDays: number,
  limit: number,
): Promise<number> {
  const r = await db.query("select sv_audit_retention_mark($1, $2) as marked", [
    Math.floor(ageDays),
    Math.floor(limit),
  ]);
  return Number(r.rows[0]?.marked ?? 0);
}
