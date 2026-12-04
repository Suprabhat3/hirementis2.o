import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

import { readSession } from "@/modules/auth/session";

export async function proxy(request: NextRequest) {
  const session = getSessionCookie(request) ? await readSession(request.headers) : null;

  if (!session || !session.user.emailVerified) {
    const url = request.nextUrl.clone();
    url.pathname = session ? "/verify-email" : "/sign-in";
    url.search = "";
    url.searchParams.set("next", request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  const pathname = request.nextUrl.pathname;
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  if (isAdminRoute && session.user.role !== "ADMIN") {
    return new NextResponse(null, { status: 403 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/onboarding/:path*",
    "/dashboard/:path*",
    "/profile/:path*",
    "/goals/:path*",
    "/roadmap/:path*",
    "/interviews/:path*",
    "/resume/:path*",
    "/achievements/:path*",
    "/admin/:path*",
  ],
};
