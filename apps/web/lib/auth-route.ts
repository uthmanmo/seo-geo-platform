import type { createAuthHandlers } from "@seo-geo/auth";

type Handlers = ReturnType<typeof createAuthHandlers>;

const ROUTES = new Map<string, keyof Handlers>(
  Object.entries({
    signup: "signup",
    "verify-email": "verifyEmail",
    login: "login",
    "mfa-verify": "mfaVerify",
    "mfa-status": "mfaStatus",
    "mfa-enroll-start": "mfaEnrollStart",
    "mfa-enroll-confirm": "mfaEnrollConfirm",
    "mfa-disable": "mfaDisable",
    "mfa-recovery-regenerate": "mfaRecoveryRegenerate",
    logout: "logout",
    "logout-all": "logoutAll",
    "request-password-reset": "requestPasswordReset",
    "reset-password": "resetPassword",
    "resend-verification": "resendVerification",
  } satisfies Record<string, keyof Handlers>),
);

/** Maps /api/auth/<action> to a handler. Unknown actions are 404; the handlers accept POST only. */
export function createAuthPost(
  handlers: Handlers,
  options: { signupOpen?: () => boolean } = {},
): (action: string, request: Request) => Promise<Response> {
  return (action, request) => {
    if (action === "signup" && options.signupOpen?.() === false) {
      return Promise.resolve(
        new Response(JSON.stringify({ code: "auth.signup_paused" }), {
          status: 503,
          headers: { "content-type": "application/json; charset=utf-8" },
        }),
      );
    }
    const name = ROUTES.get(action);
    if (name === undefined) {
      return Promise.resolve(
        new Response(JSON.stringify({ code: "not_found" }), {
          status: 404,
          headers: { "content-type": "application/json; charset=utf-8" },
        }),
      );
    }
    return handlers[name](request);
  };
}
