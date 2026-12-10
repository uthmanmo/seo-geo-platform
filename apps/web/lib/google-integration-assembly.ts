import {
  createGoogleIntegrationContract,
  createGoogleIntegrationHttp,
  createGoogleSelectionService,
  readCookie,
  type AuthService,
} from "@seo-geo/auth";
import { isFlagEnabled } from "@seo-geo/core/flags";
import {
  createGoogleDraftStore,
  createGooglePendingStore,
  storeGoogleSelection,
} from "@seo-geo/db";
import { withMember } from "@seo-geo/tenancy";
import type pg from "pg";

type OAuthDeps = Parameters<typeof createGoogleIntegrationContract>[0];
type SelectionDeps = Parameters<typeof createGoogleSelectionService>[0];
type Binding = Parameters<ReturnType<typeof createGoogleIntegrationContract>["begin"]>[0];
interface Options {
  pool: pg.Pool;
  auth: Pick<AuthService, "validateSession">;
  appOrigin: string;
  redirectUri: string;
  keyring: OAuthDeps["keyring"];
  provider: OAuthDeps["provider"];
  listProperties: SelectionDeps["listProperties"];
  now?: () => number;
  /** Unit/integration fixtures only. No production caller or route exists. */
  enabled?: (provider: Binding["provider"]) => boolean;
}

/** Unmounted Rasad assembly; transport, keyring and pool are injected. No Google client is constructed here. */
export function createGoogleIntegrationAssembly(options: Options) {
  const { pool, keyring, appOrigin, redirectUri } = options;
  if (new URL(redirectUri).origin !== appOrigin) throw new Error("invalid_redirect_uri");
  const enabled =
    options.enabled ??
    ((provider) => isFlagEnabled(provider === "gsc" ? "gscConnect" : "ga4Connect"));
  const now = options.now ?? Date.now;
  const runManager = <T>(binding: Binding, work: (db: pg.PoolClient) => Promise<T>) =>
    withMember(pool, binding.actorId, binding.workspaceId, "admin", work);
  const resolveContext: SelectionDeps["resolveContext"] = async (binding) => {
    try {
      return await runManager(binding, async (db) => {
        const row = (
          await db.query<{ domain: string; revision: number }>(
            `select s.domain::text as domain, coalesce(c.revision, 0) as revision
           from sv_sites s left join sv_google_connections c
           on c.workspace_id=s.workspace_id and c.site_id=s.id and c.provider=$3
           where s.workspace_id=$1 and s.id=$2 and s.status='verified' and s.archived_at is null
             and sv_google_active_actor_session($4)`,
            [binding.workspaceId, binding.siteId, binding.provider, binding.sessionId],
          )
        ).rows[0];
        if (!row) return null;
        return {
          site: {
            workspaceId: binding.workspaceId,
            siteId: binding.siteId,
            origin: `https://${row.domain}`,
            verified: true,
          },
          revision: row.revision,
        };
      });
    } catch {
      return null;
    }
  };
  const oauth = createGoogleIntegrationContract({
    keyring,
    redirectUri,
    enabled,
    now,
    store: createGooglePendingStore(runManager),
    provider: options.provider,
    authorize: async (b) => (await resolveContext(b)) !== null,
  });
  const selection = createGoogleSelectionService({
    keyring,
    oauth,
    now,
    enabled,
    resolveContext,
    listProperties: options.listProperties,
    drafts: createGoogleDraftStore(runManager),
    commit: (site, expected, actorId, ciphertext, sessionId, expiresAt) =>
      runManager(
        {
          workspaceId: site.workspaceId,
          siteId: site.siteId,
          provider: site.provider,
          actorId,
          sessionId,
        },
        (db) => storeGoogleSelection(db, site, expected, actorId, ciphertext, sessionId, expiresAt),
      ),
  });
  const http = createGoogleIntegrationHttp({
    appOrigin,
    enabled,
    begin: (binding) => oauth.begin(binding),
    prepare: (binding, callback) => selection.prepare(binding, callback),
    select: (binding, input) => selection.select(binding, input),
    resolveIdentity: async (request, scope) => {
      try {
        const cookie = readCookie(request.headers.get("cookie"), "__Host-session");
        if (cookie === undefined) return null;
        const session = await options.auth.validateSession(cookie);
        if (!session?.emailVerified) return null;
        const binding = { ...scope, actorId: session.userId, sessionId: session.sessionId };
        return (await resolveContext(binding)) === null
          ? null
          : { actorId: binding.actorId, sessionId: binding.sessionId };
      } catch {
        return null;
      }
    },
  });
  return (action: string, request: Request, scope: Parameters<typeof http>[2]) => {
    if (action === "callback" && new URL(request.url).pathname !== new URL(redirectUri).pathname)
      return Promise.resolve(
        new Response(null, {
          status: 404,
          headers: { "cache-control": "no-store", "referrer-policy": "no-referrer" },
        }),
      );
    return http(action, request, scope);
  };
}
