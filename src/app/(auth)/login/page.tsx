import { redirect } from "next/navigation";
import { AuthCard } from "@/features/auth/auth-card";
import { AuthNotConfiguredNotice } from "@/features/auth/auth-not-configured";
import { LoginForm } from "@/features/auth/auth-forms";
import { loginAction } from "@/app/actions/auth";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { isSupabaseConfigured } from "@/lib/supabase/config";

type SearchParams = Promise<{
  next?: string | string[];
  passwordChanged?: string;
}>;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [{ appUser }, params] = await Promise.all([
    getAuthenticatedContext(),
    searchParams,
  ]);
  if (appUser) redirect("/dashboard");
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const nextPath = getSafeRedirectPath(rawNext);
  const configured = isSupabaseConfigured();

  return (
    <AuthCard
      title="ورود به دارا"
      description="برای ادامه، وارد حساب کاربری خود شوید."
    >
      {!configured ? <AuthNotConfiguredNotice /> : null}
      <LoginForm
        action={loginAction}
        nextPath={nextPath}
        notice={
          params.passwordChanged === "1"
            ? "رمز عبور با موفقیت تغییر کرد؛ اکنون وارد شوید."
            : undefined
        }
      />
    </AuthCard>
  );
}
