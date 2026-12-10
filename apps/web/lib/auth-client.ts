export interface AuthReply {
  status: number;
  code?: string;
  next?: string;
  retryAfterSec?: number;
  /** mfa-enroll-start: the manual key and the otpauth URI, shown once. */
  secret?: string;
  otpauthUri?: string;
  /** mfa-enroll-confirm and mfa-recovery-regenerate: the new recovery codes, shown once. */
  recoveryCodes?: string[];
  /** mfa-status. */
  enabled?: boolean;
  recoveryCodesLeft?: number;
}

const ACTIONS = new Set([
  "signup",
  "verify-email",
  "login",
  "request-password-reset",
  "reset-password",
  "mfa-verify",
  "mfa-status",
  "mfa-enroll-start",
  "mfa-enroll-confirm",
  "mfa-disable",
  "mfa-recovery-regenerate",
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
    if (typeof data.secret === "string") reply.secret = data.secret;
    if (typeof data.otpauthUri === "string") reply.otpauthUri = data.otpauthUri;
    if (Array.isArray(data.recoveryCodes))
      reply.recoveryCodes = data.recoveryCodes.filter((c): c is string => typeof c === "string");
    if (typeof data.enabled === "boolean") reply.enabled = data.enabled;
    if (typeof data.recoveryCodesLeft === "number")
      reply.recoveryCodesLeft = data.recoveryCodesLeft;
    return reply;
  } catch {
    return { status: 0, code: "network" };
  }
}
