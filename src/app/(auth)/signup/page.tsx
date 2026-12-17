import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthNotConfiguredNotice } from "@/features/auth/auth-not-configured";
import { SignupForm } from "@/features/auth/auth-forms";
import { signupAction } from "@/app/actions/auth";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function SignupPage() {
  const { appUser } = await getAuthenticatedContext();
  if (appUser) redirect("/dashboard");
  const configured = isSupabaseConfigured();

  return (
    <AuthCard
      title="ساخت حساب دارا"
      description="با ایمیل خود ثبت‌نام کنید تا فضای مالی شخصی‌تان آماده شود."
    >
      {!configured ? <AuthNotConfiguredNotice /> : null}
      <SignupForm action={signupAction} />
    </AuthCard>
  );
}
