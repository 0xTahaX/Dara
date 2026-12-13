import { NextResponse, type NextRequest } from "next/server";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  if (!code || !isSupabaseConfigured()) {
    return NextResponse.redirect(new URL("/auth/callback-error", request.url));
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.redirect(new URL("/auth/callback-error", request.url));
  }

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return NextResponse.redirect(new URL("/auth/callback-error", request.url));
  }

  const fullName = data.user.user_metadata?.full_name;
  if (
    typeof fullName === "string" &&
    fullName.trim().length > 1 &&
    fullName.length <= 120
  ) {
    await supabase
      .from("profiles")
      .update({ display_name: fullName.trim() })
      .eq("user_id", data.user.id);
  }

  const recovery = url.searchParams.get("flow") === "recovery";
  const destination = recovery
    ? "/reset-password?recovery=1"
    : getSafeRedirectPath(url.searchParams.get("next"));
  return NextResponse.redirect(new URL(destination, request.url));
}
