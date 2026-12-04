import type { createAuthHandlers } from "@seo-geo/auth";

type Handlers = ReturnType<typeof createAuthHandlers>;

const ROUTES = new Map<string, keyof Handlers>(
  Object.entries({
    signup: "signup",
    "verify-email": "verifyEmail",
    login: "login",
    logout: "logout",
    "logout-all": "logoutAll",
    "request-password-reset": "requestPasswordReset",
    "reset-password": "resetPassword",
  } satisfies Record<string, keyof Handlers>),
);

/** Maps /api/auth/<action> to a handler. Unknown actions are 404; the handlers accept POST only. */
export function createAuthPost(
  handlers: Handlers,
): (action: string, request: Request) => Promise<Response> {
  return (action, request) => {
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
