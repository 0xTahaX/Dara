import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabasePublicConfig } from "./config";
import { getSupabaseCookieOptions } from "./cookie-options";

// Creates a request-scoped SSR client whose auth cookies use @supabase/ssr.
export async function createSupabaseServerClient() {
  const config = getSupabasePublicConfig();
  if (!config) return null;

  const cookieStore = await cookies();
  return createServerClient(config.url, config.key, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, {
              ...options,
              ...getSupabaseCookieOptions(),
            });
          });
        } catch {
          // Server Components cannot write response cookies; the proxy handles refreshes.
        }
      },
    },
  });
}
