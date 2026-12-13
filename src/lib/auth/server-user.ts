import "server-only";

import type { User } from "@supabase/supabase-js";
import { isE2eAuthBypassEnabled, E2E_FAKE_USER } from "./e2e-bypass";
import { getProfileDisplayName, getUserInitials } from "./profile";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AppUser = {
  id: string;
  email: string;
  name: string;
  initials: string;
  role: string;
};

export type AuthenticatedContext = {
  user: User | null;
  appUser: AppUser | null;
  profile: {
    display_name: string | null;
    locale: string;
    timezone: string;
    base_currency_code: string;
  } | null;
};

// Uses auth.getUser() for server-validated identity; the e2e fake is CI-gated.
export async function getAuthenticatedContext(): Promise<AuthenticatedContext> {
  if (isE2eAuthBypassEnabled()) {
    return {
      user: null,
      appUser: { ...E2E_FAKE_USER },
      profile: null,
    };
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { user: null, appUser: null, profile: null };

  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { user: null, appUser: null, profile: null };

  let profile: AuthenticatedContext["profile"] = null;
  const { data: row } = await supabase
    .from("profiles")
    .select("display_name,locale,timezone,base_currency_code")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (row) profile = row;

  const name = getProfileDisplayName(profile, data.user.email);
  return {
    user: data.user,
    appUser: {
      id: data.user.id,
      email: data.user.email ?? "",
      name,
      initials: getUserInitials(name),
      role: "حساب شخصی",
    },
    profile,
  };
}

export async function getVerifiedAuthUser() {
  if (isE2eAuthBypassEnabled()) return null;
  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getUser();
  return error ? null : data.user;
}
