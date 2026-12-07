// P1-01A: creates an audit run (table from 0018, guards from 0021), inside the caller's tenant
// transaction. It never bypasses row level security: the database decides who may insert (owner or
// admin of the workspace, or the job) and the 0018 trigger refuses a site that is not verified.
//   * One active run per site (unique partial index): a second one raises ActiveRunExistsError.
//   * Idempotency: the same key for the same site returns the SAME run (created: false), also when
//     two identical requests race (the insert uses the index as its conflict arbiter, and a clash on the one-active index
//     with an existing run for the same key is also a replay).
//   * An audit_log row is written in the same transaction, only when a run was created. It holds the
//     run id and site id, nothing else (no domain, no key).
// Nothing here queues a job or starts a crawl (WO-P1-01B), and the crawl flag is untouched.
import type { Queryable } from "./sv-usage.js";

export const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,100}$/;

export class ActiveRunExistsError extends Error {
  constructor() {
    super("active_run_exists");
    this.name = "ActiveRunExistsError";
  }
}
export class SiteNotVerifiedError extends Error {
  constructor() {
    super("site_not_verified");
    this.name = "SiteNotVerifiedError";
  }
}
export class BadIdempotencyKeyError extends Error {
  constructor() {
    super("bad_idempotency_key");
    this.name = "BadIdempotencyKeyError";
  }
}

export interface CreateAuditRunInput {
  workspaceId: string;
  siteId: string;
  requestedBy: string;
  idempotencyKey: string;
}

export interface CreatedRun {
  runId: string;
  status: string;
  /** False when the key had been used before and the existing run is returned. */
  created: boolean;
}

async function findByKey(db: Queryable, i: CreateAuditRunInput): Promise<CreatedRun | null> {
  const r = await db.query(
    `select id, status from sv_audit_runs
      where workspace_id = $1 and site_id = $2 and idempotency_key = $3`,
    [i.workspaceId, i.siteId, i.idempotencyKey],
  );
  const row = r.rows[0];
  return row === undefined
    ? null
    : { runId: String(row.id), status: String(row.status), created: false };
}

export async function createAuditRun(
  db: Queryable,
  input: CreateAuditRunInput,
): Promise<CreatedRun> {
  if (!IDEMPOTENCY_KEY.test(input.idempotencyKey)) throw new BadIdempotencyKeyError();
  const existing = await findByKey(db, input);
  if (existing !== null) return existing;
  let inserted;
  // A savepoint keeps the caller's transaction usable after a unique violation, so the replay
  // lookup below can still run.
  await db.query("savepoint sv_create_run");
  try {
    inserted = await db.query(
      `insert into sv_audit_runs (workspace_id, site_id, requested_by, idempotency_key)
       values ($1, $2, $3, $4)
       on conflict (workspace_id, site_id, idempotency_key) where idempotency_key is not null do nothing
       returning id, status`,
      [input.workspaceId, input.siteId, input.requestedBy, input.idempotencyKey],
    );
  } catch (error) {
    const e = error as { code?: string; constraint?: string };
    if (e.code === "23505" && e.constraint === "sv_audit_runs_one_active_idx") {
      // Two identical requests can also trip the one-active index before the key arbiter does
      // (the loser waited on the winner, which then committed). Same key means replay, not conflict.
      await db.query("rollback to savepoint sv_create_run");
      const replay = await findByKey(db, input);
      if (replay !== null) return replay;
      throw new ActiveRunExistsError();
    }
    if (e.code === "23514" && error instanceof Error && error.message.includes("verified site"))
      throw new SiteNotVerifiedError();
    throw error;
  }
  await db.query("release savepoint sv_create_run");
  const row = inserted.rows[0];
  if (row === undefined) {
    // Lost the race to an identical request that committed first: that is a replay.
    const replay = await findByKey(db, input);
    if (replay !== null) return replay;
    throw new ActiveRunExistsError();
  }
  const runId = String(row.id);
  await db.query(
    `insert into audit_log (workspace_id, actor_user_id, action, target_type, target_id, meta)
     values ($1, $2, 'audit.run_requested', 'audit_run', $3, $4)`,
    [input.workspaceId, input.requestedBy, runId, JSON.stringify({ site_id: input.siteId })],
  );
  return { runId, status: String(row.status), created: true };
}
