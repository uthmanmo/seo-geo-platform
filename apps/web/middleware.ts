import { NextResponse, type NextRequest } from "next/server";
import { localeRedirect } from "./lib/locale-redirect";

export function middleware(request: NextRequest): NextResponse {
  const decision = localeRedirect({
    pathname: request.nextUrl.pathname,
    cookie: request.cookies.get("NEXT_LOCALE")?.value ?? null,
    acceptLanguage: request.headers.get("accept-language"),
    geo: request.headers.get("x-geo-locale"),
    userAgent: request.headers.get("user-agent"),
  });
  if (decision === null) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = decision.pathname;
  const response = NextResponse.redirect(url, decision.status);
  response.headers.set("Vary", decision.vary);
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
