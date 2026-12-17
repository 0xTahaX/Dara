import { AuthCard } from "@/features/auth/auth-card";
import { AuthNotConfiguredNotice } from "@/features/auth/auth-not-configured";
import { ForgotPasswordForm } from "@/features/auth/auth-forms";
import { redirect } from "next/navigation";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { forgotPasswordAction } from "@/app/actions/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export default async function ForgotPasswordPage() {
  const { appUser } = await getAuthenticatedContext();
  if (appUser) redirect("/dashboard");
  const configured = isSupabaseConfigured();
  return (
    <AuthCard
      title="بازیابی رمز عبور"
      description="ایمیل حساب خود را وارد کنید تا پیوند بازیابی برایتان ارسال شود."
    >
      {!configured ? <AuthNotConfiguredNotice /> : null}
      <ForgotPasswordForm action={forgotPasswordAction} />
    </AuthCard>
  );
}
