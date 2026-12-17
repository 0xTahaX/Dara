import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { isE2eAuthBypassEnabled } from "@/lib/auth/e2e-bypass";
import { getSupabasePublicConfig } from "./config";
import { getSupabaseCookieOptions } from "./cookie-options";

// Refreshes the SSR session and mirrors cookie updates onto request and response.
export async function refreshSupabaseSession(request: NextRequest) {
  request.headers.set(
    "x-dara-path",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  if (isE2eAuthBypassEnabled()) return NextResponse.next({ request });

  const config = getSupabasePublicConfig();
  if (!config) return NextResponse.next({ request });

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, {
            ...options,
            ...getSupabaseCookieOptions(),
          });
        });
      },
    },
  });

  // Auth server validation also refreshes tokens before route rendering.
  await supabase.auth.getUser();
  return response;
}
