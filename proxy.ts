import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabaseConfig } from "@/lib/supabase/config";

const LOGIN_PATH = "/login";
const DEFAULT_AUTHENTICATED_PATH = "/generate-token";
const CACHE_HEADERS = ["cache-control", "expires", "pragma"];

function redirectWithCookies(
  request: NextRequest,
  destination: string | URL,
  supabaseResponse: NextResponse,
) {
  const redirectResponse = NextResponse.redirect(
    typeof destination === "string"
      ? new URL(destination, request.url)
      : destination,
  );

  for (const cookie of supabaseResponse.cookies.getAll()) {
    redirectResponse.cookies.set(cookie);
  }

  for (const header of CACHE_HEADERS) {
    const value = supabaseResponse.headers.get(header);
    if (value) {
      redirectResponse.headers.set(header, value);
    }
  }

  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  const { url, publishableKey } = getSupabaseConfig();
  const { pathname } = request.nextUrl;

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(url, publishableKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        supabaseResponse = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          supabaseResponse.cookies.set(name, value, options);
        });

        Object.entries(headers).forEach(([key, value]) => {
          supabaseResponse.headers.set(key, value);
        });
      },
    },
  });

  let isAuthenticated = false;

  try {
    const { data, error } = await supabase.auth.getClaims();
    isAuthenticated = !error && Boolean(data?.claims?.sub);
  } catch {
    isAuthenticated = false;
  }

  if (pathname === "/") {
    return redirectWithCookies(
      request,
      isAuthenticated ? DEFAULT_AUTHENTICATED_PATH : LOGIN_PATH,
      supabaseResponse,
    );
  }

  if (pathname === LOGIN_PATH) {
    if (isAuthenticated) {
      return redirectWithCookies(
        request,
        DEFAULT_AUTHENTICATED_PATH,
        supabaseResponse,
      );
    }

    return supabaseResponse;
  }

  if (!isAuthenticated) {
    const loginUrl = new URL(LOGIN_PATH, request.url);
    const nextPath = `${pathname}${request.nextUrl.search}`;

    loginUrl.searchParams.set("next", nextPath);

    return redirectWithCookies(request, loginUrl, supabaseResponse);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|sw.js|serwist/|offline.html|icons/|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
