import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_OPTIONS } from "./lib/supabase/config";

// Refresca la sesión y exige autenticación en todas las rutas de la aplicación.
export async function proxy(request) {
  let supabaseResponse = NextResponse.next({ request });
  const refreshedCookies = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookieOptions: SESSION_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          refreshedCookies.push(...cookiesToSet);
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;

  if (
    pathname === "/olvide-contrasena" ||
    pathname === "/restablecer-contrasena" ||
    pathname === "/auth/confirm" ||
    pathname === "/api/auth/solicitar-recuperacion"
  ) {
    return supabaseResponse;
  }

  if (pathname === "/login") {
    if (!user) return supabaseResponse;

    const requestedPath = request.nextUrl.searchParams.get("next");
    const candidate = requestedPath
      ? new URL(requestedPath, request.url)
      : null;
    const destination =
      candidate?.origin === request.nextUrl.origin &&
      candidate.pathname !== "/login"
        ? `${candidate.pathname}${candidate.search}${candidate.hash}`
        : "/";
    const response = NextResponse.redirect(new URL(destination, request.url));
    refreshedCookies.forEach(({ name, value, options }) =>
      response.cookies.set(name, value, options)
    );
    return response;
  }

  if (!user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set(
      "next",
      `${request.nextUrl.pathname}${request.nextUrl.search}`
    );
    const response = NextResponse.redirect(loginUrl);
    refreshedCookies.forEach(({ name, value, options }) =>
      response.cookies.set(name, value, options)
    );
    return response;
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
