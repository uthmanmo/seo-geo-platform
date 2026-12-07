import { loadEnv } from "@seo-geo/core";
import { buildAccountExport } from "../../../../lib/account-export";
import { getAuthServer } from "../../../../lib/auth-service";
import { getPool } from "../../../../lib/db-pool";
import { logger } from "../../../../lib/logger";
import { RULES, withinLimit } from "../../../../lib/rate-limits";
import { readSessionToken } from "../../../../lib/settings-data";

// X05a: POST only, same origin only, password confirmed, rate limited, never cached. The answer is
// a file download. A failure sends the browser back to the settings page with a short code.

const LANGS = new Set(["en", "ar"]);
const SLUG = /^[A-Za-z0-9_-]{1,80}$/;

function back(lang: string, ws: string, code: string): Response {
  const base = new URL(loadEnv().APP_URL);
  const target = new URL(`/${lang}/w/${ws}/settings?exportError=${code}`, base);
  return new Response(null, {
    status: 303,
    headers: { location: target.toString(), "cache-control": "no-store" },
  });
}

export async function POST(request: Request): Promise<Response> {
  const env = loadEnv();
  const origin = request.headers.get("origin");
  if (origin === null || origin !== new URL(env.APP_URL).origin) {
    return new Response(null, { status: 403, headers: { "cache-control": "no-store" } });
  }
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
  }
  const langRaw = form.get("lang");
  const wsRaw = form.get("ws");
  const lang = typeof langRaw === "string" && LANGS.has(langRaw) ? langRaw : "en";
  const ws = typeof wsRaw === "string" && SLUG.test(wsRaw) ? wsRaw : null;
  if (ws === null)
    return new Response(null, { status: 400, headers: { "cache-control": "no-store" } });
  const password = form.get("password");
  const token = await readSessionToken();
  const { service } = getAuthServer();
  // The user id comes from the validated session only, never from the form.
  if (token === undefined) return back(lang, ws, "auth");
  const result = await service.exportAccount(token, password);
  if (!result.ok) {
    const e = result.error;
    return back(
      lang,
      ws,
      e === "rate_limited"
        ? "rate"
        : e === "invalid"
          ? "password"
          : e === "no_password"
            ? "generic"
            : "auth",
    );
  }
  if (!(await withinLimit(RULES.dataExport, result.userId))) return back(lang, ws, "rate");
  try {
    const file = await buildAccountExport(getPool(), result.userId, result.account);
    logger.info("account.export", { userId: result.userId, workspaces: file.workspaces.length });
    const day = file.exportedAt.slice(0, 10);
    return new Response(JSON.stringify(file, null, 2), {
      status: 200,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename="rasad-my-data-${day}.json"`,
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch (error) {
    logger.error("account.export.failed", {
      userId: result.userId,
      error: error instanceof Error ? error.name : "unknown",
    });
    return back(lang, ws, "generic");
  }
}
