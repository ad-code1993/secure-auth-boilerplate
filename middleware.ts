import NextAuth from "next-auth";
import { authConfig } from "@/modules/auth/infrastructure/auth.config";

const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const { pathname } = req.nextUrl;
  
  const isAuthRoute = pathname.startsWith("/login") || pathname.startsWith("/signup");
  const isApiAuthRoute = pathname.startsWith("/api/auth");
  
  if (isApiAuthRoute) return null;

  if (isAuthRoute) {
    if (isLoggedIn) {
      return Response.redirect(new URL("/dashboard", req.nextUrl));
    }
    return null;
  }

  // Protect all other routes by default (except public landing if added later)
  if (!isLoggedIn) {
    return Response.redirect(new URL("/login", req.nextUrl));
  }

  return null;
});

// Do not ignore /api entirely, only ignore static assets
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
