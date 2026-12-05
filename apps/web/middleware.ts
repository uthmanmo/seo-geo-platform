import { NextResponse, type NextRequest } from "next/server";
import { localeRedirect } from "./lib/locale-redirect";
import { makeNonce, securityHeaders } from "./lib/security-headers";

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
    response = NextResponse.next({ request: { headers: forwarded } });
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
