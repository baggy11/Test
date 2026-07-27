import { NextResponse, type NextRequest } from "next/server";

const COOKIE_NAME = "mise_session";

const PUBLIC_PATHS = new Set(["/", "/sign-in", "/sign-up"]);

/**
 * Fast-path redirects only.
 *
 * Middleware runs on the edge with no database access, so it can only check
 * whether a session *cookie* exists — not whether it is valid. Real
 * authorisation happens in `requireUser()` on the server. This exists purely so
 * a signed-out user hitting /planner gets an instant redirect instead of a
 * server round-trip that renders a shell and then bounces them.
 */
export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSessionCookie = request.cookies.has(COOKIE_NAME);

  if (!hasSessionCookie && !PUBLIC_PATHS.has(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/sign-in";
    // Preserve the destination so sign-in can return the user where they meant to go.
    if (pathname !== "/") url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (hasSessionCookie && (pathname === "/sign-in" || pathname === "/sign-up")) {
    const url = request.nextUrl.clone();
    url.pathname = "/today";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Everything except static assets, the service worker and the manifest.
    "/((?!api|_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icons|offline).*)",
  ],
};
