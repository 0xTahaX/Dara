import { AuthCard } from "@/features/auth/auth-card";
import { AuthNotConfiguredNotice } from "@/features/auth/auth-not-configured";
import { ResetPasswordForm } from "@/features/auth/auth-forms";
import { resetPasswordAction } from "@/app/actions/auth";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type SearchParams = Promise<{ recovery?: string }>;

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [params, user] = await Promise.all([
    searchParams,
    getVerifiedAuthUser(),
  ]);
  const recoveryFlow = params.recovery === "1" && Boolean(user);
  const configured = isSupabaseConfigured();

  return (
    <AuthCard
      title="رمز عبور جدید"
      description="یک رمز تازه برای حساب خود انتخاب کنید."
    >
      {!configured ? <AuthNotConfiguredNotice /> : null}
      <ResetPasswordForm
        action={resetPasswordAction}
        recoveryFlow={recoveryFlow}
        email={user?.email ?? ""}
      />
    </AuthCard>
  );
}
