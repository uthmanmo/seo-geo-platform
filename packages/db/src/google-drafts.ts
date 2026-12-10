import { createHash } from "node:crypto";
import type { Client } from "pg";

interface Binding {
  workspaceId: string;
  siteId: string;
  actorId: string;
  sessionId: string;
  provider: "gsc" | "ga4";
}
interface Draft {
  encryptedGrant: string;
  ticket: string;
  expiresAt: number;
}
interface Row {
  sealed_grant: string;
  sealed_ticket: string;
  expires_at: Date;
}

type RunAsManager = <T>(b: Binding, fn: (db: Pick<Client, "query">) => Promise<T>) => Promise<T>;
const handlePattern = /^[A-Za-z0-9_-]{43}$/;
const keys = (b: Binding, handle: string) => [
  b.workspaceId,
  b.siteId,
  b.actorId,
  b.sessionId,
  b.provider,
  createHash("sha256").update(handle).digest("base64url"),
];
async function bindSession(db: Pick<Client, "query">, sessionId: string) {
  await db.query("select set_config('app.google_session_id',$1,true)", [sessionId]);
}

/** The runner must use a fresh tenant transaction from the authenticated server identity. */
export function createGoogleDraftStore(runAsManager: RunAsManager) {
  return {
    async save(handle: string, draft: Draft, binding: Binding): Promise<void> {
      try {
        if (!handlePattern.test(handle) || !Number.isSafeInteger(draft.expiresAt))
          throw new Error();
        await runAsManager(binding, async (db) => {
          await bindSession(db, binding.sessionId);
          await db.query(
            `insert into sv_google_selection_drafts
            (workspace_id,site_id,actor_id,session_id,provider,handle_digest,sealed_grant,sealed_ticket,expires_at)
            values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
            [
              ...keys(binding, handle),
              draft.encryptedGrant,
              draft.ticket,
              new Date(draft.expiresAt),
            ],
          );
        });
      } catch {
        throw new Error("draft_save_failed");
      }
    },
    async load(handle: string, binding: Binding): Promise<Draft | null> {
      if (!handlePattern.test(handle)) return null;
      try {
        return await runAsManager(binding, async (db) => {
          await bindSession(db, binding.sessionId);
          const row = (
            await db.query<Row>(
              `select sealed_grant,sealed_ticket,expires_at from sv_google_selection_drafts
            where workspace_id=$1 and site_id=$2 and actor_id=$3 and session_id=$4 and provider=$5 and handle_digest=$6`,
              keys(binding, handle),
            )
          ).rows[0];
          return row === undefined
            ? null
            : {
                encryptedGrant: row.sealed_grant,
                ticket: row.sealed_ticket,
                expiresAt: row.expires_at.getTime(),
              };
        });
      } catch {
        throw new Error("draft_load_failed");
      }
    },
  };
}
