import { NextResponse, type NextRequest } from "next/server";
import { localeRedirect } from "./lib/locale-redirect";
import { makeNonce, securityHeaders } from "./lib/security-headers";
import { visitorCountry } from "./lib/visitor-country";

export function middleware(request: NextRequest): NextResponse {
  const nonce = makeNonce();
  const headers = securityHeaders({ nonce, dev: process.env.NODE_ENV !== "production" });
  const decision = localeRedirect({
    pathname: request.nextUrl.pathname,
    cookie: request.cookies.get("NEXT_LOCALE")?.value ?? null,
    acceptLanguage: request.headers.get("accept-language"),
    geo: request.headers.get("x-geo-locale"),
    userAgent: request.headers.get("user-agent"),
  });
  let response: NextResponse;
  if (decision === null) {
    // Next reads the nonce from the request's CSP header and puts it on its own scripts.
    const forwarded = new Headers(request.headers);
    forwarded.set("x-nonce", nonce);
    forwarded.set("Content-Security-Policy", headers["Content-Security-Policy"] ?? "");
    // Forward the detected visitor country to the app (pricing group highlight). Set or delete,
    // never pass a client-supplied value through.
    const country = visitorCountry((name) => request.headers.get(name));
    if (country === null) {
      forwarded.delete("x-visitor-country");
    } else {
      forwarded.set("x-visitor-country", country);
    }
    response = NextResponse.next({ request: { headers: forwarded } });
    response.headers.append("Vary", "x-visitor-country");
  } else {
    const url = request.nextUrl.clone();
    url.pathname = decision.pathname;
    response = NextResponse.redirect(url, decision.status);
    response.headers.set("Vary", decision.vary);
  }
  for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|robots.txt|sitemap.xml).*)"],
};
