// Accepting a workspace invite (backend). POST only, same origin only, JSON body { token }, a signed-in
// session required, rate limited per user, never cached. Every refusal that depends on the invite (bad,
// used, expired, revoked, other account's address, unverified account) is ONE answer, so a caller cannot
// learn which part failed. The rules themselves live in the database function workspace_invite_accept
// (migration 0004) and WorkspaceService.acceptInvite; this file only guards the door and shapes the answer.
export interface InviteAcceptDeps {
  /** Canonical app origin, from APP_URL. */
  appOrigin: string;
  /** User id from the validated session cookie, or null when there is no valid session. Never from the body. */
  readUserId(): Promise<string | null>;
  /** False when the user is over the limit or the counter cannot be read. */
  withinLimit(userId: string): Promise<boolean>;
  accept(userId: string, token: unknown): Promise<{ workspaceId: string; role: string }>;
  /** Called with the error name only (never a message, never the token). */
  logFailure?(name: string): void;
}

const MAX_BODY_BYTES = 2048;
const HEADERS = { "cache-control": "no-store", "content-type": "application/json; charset=utf-8" };

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: HEADERS });
}

export async function handleInviteAccept(
  request: Request,
  deps: InviteAcceptDeps,
): Promise<Response> {
  if (request.headers.get("origin") !== deps.appOrigin) return json(403, { code: "forbidden" });
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return json(415, { code: "validation" });
  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json(400, { code: "validation" });
  }
  if (raw.length > MAX_BODY_BYTES) return json(413, { code: "validation" });
  let token: unknown;
  try {
    const body: unknown = JSON.parse(raw);
    token =
      typeof body === "object" && body !== null ? (body as { token?: unknown }).token : undefined;
  } catch {
    return json(400, { code: "validation" });
  }
  if (typeof token !== "string") return json(400, { code: "validation" });
  const userId = await deps.readUserId();
  if (userId === null) return json(401, { code: "auth.unauthenticated" });
  if (!(await deps.withinLimit(userId))) return json(429, { code: "rate_limited" });
  try {
    const joined = await deps.accept(userId, token);
    return json(200, { workspaceId: joined.workspaceId, role: joined.role });
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    const code = (error as { code?: unknown }).code;
    if (code === "invalid_invite" || code === "email_not_verified") {
      return json(400, { code: "invite.invalid" });
    }
    deps.logFailure?.(name);
    return json(500, { code: "error" });
  }
}
