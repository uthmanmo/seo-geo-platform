import type { Queryable } from "./sv-usage.js";

interface AcceptedProofSnapshot {
  verificationId: string;
  verifiedAt: Date;
}

/** Fixture-only metadata read. Caller must hold an authorized tenant transaction. */
export async function readAcceptedProofSnapshotFixture(
  db: Queryable,
  workspaceId: string,
  siteId: string,
): Promise<AcceptedProofSnapshot | null> {
  const result = await db.query(
    `select v.id as "verificationId", v.verified_at as "verifiedAt"
       from sv_sites s
       join sv_site_verifications v on v.site_id = s.id and v.workspace_id = s.workspace_id
       where s.workspace_id = $1 and s.id = $2
         and s.status = 'verified' and s.archived_at is null
         and v.status = 'verified' and v.verified_at = s.verified_at
       limit 2`,
    [workspaceId, siteId],
  );
  // A snapshot is usable only when exactly one stored proof matches. Never fall back to newest.
  const proof = result.rows.length === 1 ? result.rows[0] : undefined;
  return typeof proof?.verificationId === "string" && proof.verifiedAt instanceof Date
    ? { verificationId: proof.verificationId, verifiedAt: proof.verifiedAt }
    : null;
}

/** Read-only fixture check; not a write guard. A future write must compare inside its own statement. */
export async function isAcceptedProofSnapshotCurrentFixture(
  db: Queryable,
  scope: { workspaceId: string; siteId: string },
  observed: AcceptedProofSnapshot,
): Promise<boolean> {
  const current = await readAcceptedProofSnapshotFixture(db, scope.workspaceId, scope.siteId);
  return (
    current !== null &&
    current.verificationId === observed.verificationId &&
    current.verifiedAt.getTime() === observed.verifiedAt.getTime()
  );
}
