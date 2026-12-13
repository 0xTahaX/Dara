"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabasePublicConfig } from "./config";

let browserClient: SupabaseClient | null = null;

// Reuses the cookie-backed browser client, or returns null when unconfigured.
export function createSupabaseBrowserClient() {
  if (browserClient) return browserClient;
  const config = getSupabasePublicConfig();
  if (!config) return null;
  browserClient = createBrowserClient(config.url, config.key);
  return browserClient;
}
