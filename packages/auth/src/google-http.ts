import { isFlagEnabled } from "@seo-geo/core/flags";
import type { createGoogleIntegrationContract } from "./google-integration.ts";
import type { createGoogleSelectionService } from "./google-selection-service.ts";

type Begin = ReturnType<typeof createGoogleIntegrationContract>["begin"];
type Binding = Parameters<Begin>[0];
type Scope = Pick<Binding, "workspaceId" | "siteId" | "provider">;
type Selection = ReturnType<typeof createGoogleSelectionService>;
interface Dependencies extends Pick<Selection, "prepare" | "select"> {
  appOrigin: string;
  /** Resolve the real cookie session and authorize the requested workspace/site as owner/admin. */
  resolveIdentity(
    request: Request,
    scope: Scope,
  ): Promise<Pick<Binding, "actorId" | "sessionId"> | null>;
  begin: Begin;
  /** Synthetic overrides only. Neither default flag is enabled. */
  enabled?(provider: Scope["provider"]): boolean;
}
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const opaque = /^[A-Za-z0-9_-]{43}$/;
const maxBody = 4096;
function json(status: number, value: object) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
      "x-content-type-options": "nosniff",
    },
  });
}
async function readSelection(request: Request): Promise<Parameters<Selection["select"]>[1] | null> {
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() !== "application/json"
  )
    return null;
  const length = request.headers.get("content-length");
  if ((length !== null && (!/^\d+$/.test(length) || Number(length) > maxBody)) || !request.body)
    return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(maxBody);
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      const value: unknown = chunk.value;
      if (!(value instanceof Uint8Array) || size + value.length > maxBody) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      bytes.set(value, size);
      size += value.length;
    }
    const parsed: unknown = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
    if (
      typeof parsed !== "object" ||
      parsed === null ||
      Array.isArray(parsed) ||
      Object.keys(parsed).some((key) => !["handle", "property", "confirmedOrigin"].includes(key)) ||
      !("handle" in parsed) ||
      typeof parsed.handle !== "string" ||
      !opaque.test(parsed.handle) ||
      !("property" in parsed) ||
      typeof parsed.property !== "string" ||
      parsed.property.length < 1 ||
      parsed.property.length > 512
    )
      return null;
    if (!("confirmedOrigin" in parsed)) return { handle: parsed.handle, property: parsed.property };
    if (typeof parsed.confirmedOrigin !== "string" || parsed.confirmedOrigin.length > 270)
      return null;
    return {
      handle: parsed.handle,
      property: parsed.property,
      confirmedOrigin: parsed.confirmedOrigin,
    };
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

/** Unmounted HTTP contract. Route scope comes from a future server mount, never the JSON body. */
export function createGoogleIntegrationHttp(deps: Dependencies) {
  const origin = new URL(deps.appOrigin);
  if (origin.protocol !== "https:" || origin.origin !== deps.appOrigin)
    throw new Error("invalid_app_origin");
  return async (
    action: string,
    request: Request,
    route: { workspaceId: string; siteId: string; provider: string },
  ): Promise<Response> => {
    const { workspaceId, siteId, provider } = route;
    if (
      (provider !== "gsc" && provider !== "ga4") ||
      !uuid.test(workspaceId) ||
      !uuid.test(siteId) ||
      !["begin", "callback", "select"].includes(action) ||
      !(deps.enabled?.(provider) ?? isFlagEnabled(provider === "gsc" ? "gscConnect" : "ga4Connect"))
    )
      return json(404, { code: "not_found" });
    const method = action === "callback" ? "GET" : "POST";
    if (request.method !== method) return json(405, { code: "method_not_allowed" });
    if (
      new URL(request.url).origin !== origin.origin ||
      (method === "POST" &&
        (request.headers.get("origin") !== origin.origin ||
          request.headers.get("sec-fetch-site") === "cross-site"))
    )
      return json(403, { code: "forbidden" });
    const scope = { workspaceId, siteId, provider } satisfies Scope;
    try {
      const identity = await deps.resolveIdentity(request, scope);
      if (!identity || !uuid.test(identity.actorId) || !uuid.test(identity.sessionId))
        return json(403, { code: "forbidden" });
      const binding = { ...scope, actorId: identity.actorId, sessionId: identity.sessionId };
      if (action === "begin") {
        if (request.body !== null) return json(400, { code: "invalid_request" });
        const { state, codeChallenge, redirectUri, scope: permission } = await deps.begin(binding);
        return json(200, { state, codeChallenge, redirectUri, scope: permission });
      }
      if (action === "select") {
        const value = await readSelection(request);
        if (!value) return json(400, { code: "invalid_request" });
        const { revision } = await deps.select(binding, value);
        return json(200, { revision });
      }
      const query = new URL(request.url).searchParams;
      const [state] = query.getAll("state");
      const [code] = query.getAll("code");
      if (
        query.has("error") ||
        query.getAll("state").length !== 1 ||
        query.getAll("code").length !== 1 ||
        state === undefined ||
        !opaque.test(state) ||
        code === undefined ||
        code.length < 1 ||
        code.length > 4096
      )
        return json(400, { code: "invalid_request" });
      const { handle, choices } = await deps.prepare(binding, { state, code });
      return json(200, {
        handle,
        choices: choices.map(({ provider, property, label }) => ({ provider, property, label })),
      });
    } catch {
      return json(409, { code: "connection_unavailable" });
    }
  };
}
