import type { Client } from "pg";

interface Binding {
  workspaceId: string;
  siteId: string;
  actorId: string;
  sessionId: string;
  provider: "gsc" | "ga4";
}
interface Pending {
  state: string;
  binding: Binding;
  expiresAt: number;
  sealedVerifier: string;
}
interface PendingRow {
  expires_at: Date;
  sealed_verifier: string;
}

type RunAsManager = <T>(
  binding: Binding,
  fn: (db: Pick<Client, "query">) => Promise<T>,
) => Promise<T>;

/** Supply the trusted, transaction-local withMember(admin) runner. Not mounted in any route. */
export function createGooglePendingStore(runAsManager: RunAsManager) {
  return {
    async save(pending: Pending): Promise<void> {
      const { binding, state, sealedVerifier } = pending;
      try {
        await runAsManager(binding, async (db) => {
          await db.query(
            `insert into sv_google_pending
               (workspace_id, site_id, actor_id, session_id, provider, state_digest, sealed_verifier, expires_at)
             values ($1,$2,$3,$4,$5,$6,$7,least($8::timestamptz, now() + interval '5 minutes'))`,
            [
              binding.workspaceId,
              binding.siteId,
              binding.actorId,
              binding.sessionId,
              binding.provider,
              state,
              sealedVerifier,
              new Date(pending.expiresAt),
            ],
          );
        });
      } catch {
        throw new Error("pending_save_failed");
      }
    },
    async consume(state: string, expected: Binding, now: number): Promise<Pending | null> {
      try {
        return await runAsManager(expected, async (db) => {
          const result = await db.query<PendingRow>(
            `update sv_google_pending set consumed_at = now()
              where workspace_id=$1 and site_id=$2 and actor_id=$3 and session_id=$4 and provider=$5
                and state_digest=$6 and consumed_at is null and expires_at > now() and expires_at > $7
              returning expires_at, sealed_verifier`,
            [
              expected.workspaceId,
              expected.siteId,
              expected.actorId,
              expected.sessionId,
              expected.provider,
              state,
              new Date(now),
            ],
          );
          const row = result.rows[0];
          if (row === undefined) return null;
          return {
            state,
            binding: { ...expected },
            expiresAt: row.expires_at.getTime(),
            sealedVerifier: row.sealed_verifier,
          };
        });
      } catch {
        throw new Error("pending_consume_failed");
      }
    },
  };
}
