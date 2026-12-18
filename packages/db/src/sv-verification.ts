// Z1.2: stores the state of a site ownership check (sv_site_verifications and sv_sites).
// The check itself lives in packages/core/src/site-verification.ts. This file only records what
// happened, inside the caller's tenant transaction, so row level security applies. No network.
import type { Queryable } from "./sv-usage.js";

export type VerificationMethod = "dns_txt" | "html_file" | "meta_tag";

export interface StartInput {
  workspaceId: string;
  siteId: string;
  method: VerificationMethod;
  /** 43 url-safe characters from the core token generator. */
  token: string;
  /** How long the challenge stays valid. Required: the number is a product decision (open item). */
  ttlHours: number;
  now: Date;
}

export interface StartedVerification {
  id: string;
  token: string;
  expiresAt: Date;
}

export async function startVerification(
  db: Queryable,
  input: StartInput,
): Promise<StartedVerification> {
  if (!Number.isFinite(input.ttlHours) || input.ttlHours <= 0) throw new Error("invalid ttlHours");
  const expiresAt = new Date(input.now.getTime() + input.ttlHours * 3_600_000);
  const r = await db.query(
    `insert into sv_site_verifications (workspace_id, site_id, method, token, expires_at, created_at)
     values ($1, $2, $3, $4, $5, $6) returning id`,
    [
      input.workspaceId,
      input.siteId,
      input.method,
      input.token,
      expiresAt.toISOString(),
      input.now.toISOString(),
    ],
  );
  return { id: String(r.rows[0]?.id), token: input.token, expiresAt };
}

export type Outcome = { ok: true } | { ok: false; code: string };
export type Recorded = "verified" | "failed" | "expired" | "domain_already_verified";

/**
 * Records one check result. A verification that is not pending is final and is refused.
 * Success marks a pending site verified, or advances the accepted proof timestamp on an already
 * verified site. If another workspace verified the domain, the check records domain_already_verified.
 */
export async function recordVerification(
  db: Queryable,
  input: { verificationId: string; outcome: Outcome; now: Date },
): Promise<Recorded> {
  const row = (
    await db.query(
      "select id, site_id, status from sv_site_verifications where id = $1 for update",
      [input.verificationId],
    )
  ).rows[0];
  if (row === undefined) throw new Error("verification not found");
  if (row.status !== "pending") throw new Error("verification is already final");
  const now = input.now.toISOString();

  const fail = async (code: string, status: "failed" | "expired"): Promise<Recorded> => {
    const u = await db.query(
      `update sv_site_verifications set status = $2, checked_at = $3, failure_code = $4
        where id = $1 and status = 'pending'`,
      [input.verificationId, status, now, code],
    );
    if (u.rowCount === 0) {
      throw new Error("not allowed to record this verification");
    }
    return status === "expired" ? "expired" : "failed";
  };

  if (!input.outcome.ok) {
    return fail(input.outcome.code, input.outcome.code === "expired" ? "expired" : "failed");
  }

  await db.query("savepoint sv_verify");
  try {
    const site = await db.query(
      `update sv_sites set status = 'verified', verified_at = $2
        where id = $1 and (status = 'pending' or (status = 'verified' and verified_at < $2))`,
      [row.site_id, now],
    );
    if (site.rowCount === 0) {
      await db.query("rollback to savepoint sv_verify");
      throw new Error("site cannot accept this verification");
    }
    const v = await db.query(
      `update sv_site_verifications set status = 'verified', checked_at = $2, verified_at = $2
        where id = $1 and status = 'pending'`,
      [input.verificationId, now],
    );
    if (v.rowCount === 0) {
      await db.query("rollback to savepoint sv_verify");
      throw new Error("not allowed to record this verification");
    }
    await db.query("release savepoint sv_verify");
    return "verified";
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      await db.query("rollback to savepoint sv_verify");
      await fail("domain_already_verified", "failed");
      return "domain_already_verified";
    }
    throw error;
  }
}
