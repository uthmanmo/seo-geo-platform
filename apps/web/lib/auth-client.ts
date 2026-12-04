export interface AuthReply {
  status: number;
  code?: string;
  next?: string;
  retryAfterSec?: number;
}

const ACTIONS = new Set([
  "signup",
  "verify-email",
  "login",
  "request-password-reset",
  "reset-password",
]);

/** POSTs JSON to /api/auth/<action>. Never throws; a network failure is status 0 with code "network". */
export async function postAuth(
  action: string,
  body: Record<string, unknown>,
  doFetch: typeof fetch = fetch,
): Promise<AuthReply> {
  if (!ACTIONS.has(action)) return { status: 0, code: "unknown_action" };
  try {
    const response = await doFetch(`/api/auth/${action}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    let data: Record<string, unknown> = {};
    try {
      const parsed: unknown = await response.json();
      if (typeof parsed === "object" && parsed !== null) data = parsed as Record<string, unknown>;
    } catch {
      // Empty or non-JSON body: keep the status only.
    }
    const reply: AuthReply = { status: response.status };
    if (typeof data.code === "string") reply.code = data.code;
    if (typeof data.next === "string") reply.next = data.next;
    if (typeof data.retryAfterSec === "number") reply.retryAfterSec = data.retryAfterSec;
    if (data.ok === true && reply.code === undefined) reply.code = "ok";
    return reply;
  } catch {
    return { status: 0, code: "network" };
  }
}
