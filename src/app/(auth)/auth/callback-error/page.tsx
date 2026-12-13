import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthNotConfiguredNotice } from "@/features/auth/auth-not-configured";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function AuthCallbackErrorPage() {
  const { appUser } = await getAuthenticatedContext();
  if (appUser) redirect("/dashboard");
  const configured = isSupabaseConfigured();
  return (
    <AuthCard
      title="پیوند ورود معتبر نیست"
      description="امکان تکمیل ورود یا بازیابی رمز از این پیوند وجود نداشت."
    >
      {!configured ? <AuthNotConfiguredNotice /> : null}
      <div className="space-y-4">
        <p
          role="alert"
          aria-live="polite"
          className="text-muted-foreground text-sm leading-7"
        >
          ممکن است پیوند منقضی یا قبلاً استفاده شده باشد. دوباره درخواست پیوند
          کنید.
        </p>
        <div className="flex flex-wrap gap-4">
          <Link
            href="/login"
            className="text-primary text-sm underline-offset-4 hover:underline"
          >
            ورود
          </Link>
          <Link
            href="/forgot-password"
            className="text-primary text-sm underline-offset-4 hover:underline"
          >
            بازیابی رمز عبور
          </Link>
        </div>
      </div>
    </AuthCard>
  );
}
