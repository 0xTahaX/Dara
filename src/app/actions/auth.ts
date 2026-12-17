"use server";

import { redirect } from "next/navigation";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { mapSupabaseAuthError } from "@/lib/auth/errors";
import type { AuthActionState } from "@/lib/auth/action-state";
import {
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  loginSchema,
  profileNameSchema,
  resetPasswordSchema,
  signupSchema,
} from "@/lib/auth/schemas";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { logAuthActionError } from "@/lib/auth/safe-auth-log";
import { isSupabaseOrigin } from "@/lib/supabase/origin";
import { SUPABASE_URL_CONFIGURATION_MESSAGE } from "@/lib/supabase/config";

function notConfiguredMessage() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return url && !isSupabaseOrigin(url)
    ? SUPABASE_URL_CONFIGURATION_MESSAGE
    : "احراز هویت هنوز پیکربندی نشده است.";
}

function invalidState(error: {
  flatten: () => { fieldErrors: Record<string, string[] | undefined> };
}): AuthActionState {
  return {
    kind: "validation",
    message: "لطفاً موارد مشخص‌شده را اصلاح کنید.",
    fieldErrors: Object.fromEntries(
      Object.entries(error.flatten().fieldErrors).filter(
        (entry): entry is [string, string[]] => Boolean(entry[1]?.length),
      ),
    ),
  };
}

async function callbackUrl(path: string): Promise<string | null> {
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL;
  if (configuredOrigin) {
    if (!isSupabaseOrigin(configuredOrigin)) return null;
    return new URL(path, configuredOrigin).toString();
  }
  if (process.env.NODE_ENV === "development") {
    return new URL(path, "http://localhost:3000").toString();
  }
  return null;
}

export async function loginAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return invalidState(parsed.error);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };

  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    logAuthActionError("login", error);
    return {
      kind: "auth-error",
      message: mapSupabaseAuthError(error, "login"),
    };
  }

  const next = getSafeRedirectPath(formData.get("next"));
  redirect(next);
}

export async function signupAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = signupSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    passwordConfirmation: formData.get("passwordConfirmation"),
  });
  if (!parsed.success) return invalidState(parsed.error);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };

  const emailRedirectTo = await callbackUrl("/auth/callback?next=%2Fdashboard");
  if (!emailRedirectTo) {
    return {
      kind: "message",
      message:
        "برای ثبت‌نام، نشانی HTTPS سایت را در NEXT_PUBLIC_SITE_URL تنظیم کنید.",
    };
  }
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo,
    },
  });
  if (error) {
    logAuthActionError("signup", error);
    return {
      kind: "auth-error",
      message: mapSupabaseAuthError(error, "signup"),
    };
  }

  if (data.session && data.user) {
    const { error: profileError } = await supabase.rpc(
      "update_my_profile_name",
      {
        p_display_name: parsed.data.fullName,
      },
    );
    if (profileError) logAuthActionError("signup", profileError);
    redirect("/dashboard");
  }

  return {
    kind: "confirmation",
    message: "ایمیل خود را بررسی کنید و پیوند تأیید را باز کنید.",
  };
}

export async function forgotPasswordAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });
  if (!parsed.success) return invalidState(parsed.error);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };

  const callback = await callbackUrl(
    "/auth/callback?flow=recovery&next=%2Freset-password%3Frecovery%3D1",
  );
  if (!callback) {
    return {
      kind: "message",
      message:
        "برای بازیابی رمز، نشانی HTTPS سایت را در NEXT_PUBLIC_SITE_URL تنظیم کنید.",
    };
  }
  const { error } = await supabase.auth.resetPasswordForEmail(
    parsed.data.email,
    {
      redirectTo: callback,
    },
  );

  if (error) {
    logAuthActionError("forgot-password", error);
    const combined = `${error.code ?? ""} ${error.message}`.toLowerCase();
    if (/user_not_found|email_not_found|not found/.test(combined)) {
      return {
        kind: "success",
        message:
          "اگر حسابی با این ایمیل وجود داشته باشد، پیوند بازیابی ارسال می‌شود.",
      };
    }
    return {
      kind: "auth-error",
      message: mapSupabaseAuthError(error, "default"),
    };
  }

  return {
    kind: "success",
    message:
      "اگر حسابی با این ایمیل وجود داشته باشد، پیوند بازیابی ارسال می‌شود.",
  };
}

export async function resetPasswordAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  if (formData.get("recoveryFlow") !== "true") {
    return {
      kind: "auth-error",
      message: "پیوند بازیابی معتبر نیست؛ درخواست تازه‌ای ثبت کنید.",
    };
  }

  const user = await getVerifiedAuthUser();
  if (!user) {
    return {
      kind: "auth-error",
      message: "نشست بازیابی پیدا نشد؛ پیوند تازه‌ای درخواست کنید.",
    };
  }
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password"),
    passwordConfirmation: formData.get("passwordConfirmation"),
    email: user.email ?? "",
  });
  if (!parsed.success) return invalidState(parsed.error);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) {
    logAuthActionError("reset-password", error);
    return {
      kind: "auth-error",
      message: mapSupabaseAuthError(error, "reset"),
    };
  }
  const { error: signOutError } = await supabase.auth.signOut();
  if (signOutError) logAuthActionError("sign-out", signOutError);
  redirect("/login?passwordChanged=1");
}

export async function updateProfileAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = profileNameSchema.safeParse({
    fullName: formData.get("fullName"),
  });
  if (!parsed.success) return invalidState(parsed.error);

  const user = await getVerifiedAuthUser();
  if (!user) redirect("/login");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };

  const { error } = await supabase.rpc("update_my_profile_name", {
    p_display_name: parsed.data.fullName,
  });
  if (error)
    return {
      kind: "auth-error",
      message: "ذخیرهٔ نام انجام نشد. دوباره تلاش کنید.",
    };
  return { kind: "success", message: "نام پروفایل ذخیره شد." };
}

export async function changePasswordAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const user = await getVerifiedAuthUser();
  if (!user) redirect("/login");
  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    password: formData.get("password"),
    passwordConfirmation: formData.get("passwordConfirmation"),
    email: user.email ?? "",
  });
  if (!parsed.success) return invalidState(parsed.error);

  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };
  const { data: verified, error: verificationError } =
    await supabase.auth.signInWithPassword({
      email: user.email ?? parsed.data.email,
      password: parsed.data.currentPassword,
    });
  if (verificationError || verified.user?.id !== user.id) {
    if (verificationError)
      logAuthActionError("change-password", verificationError);
    return {
      kind: "auth-error",
      message: "رمز عبور فعلی نادرست است.",
    };
  }
  const { error } = await supabase.auth.updateUser({
    password: parsed.data.password,
  });
  if (error) {
    logAuthActionError("change-password", error);
    return {
      kind: "auth-error",
      message: mapSupabaseAuthError(error, "reset"),
    };
  }
  return { kind: "success", message: "رمز عبور تغییر کرد." };
}

export async function signOutOtherSessionsAction(
  _previous: AuthActionState | undefined,
  _formData: FormData,
): Promise<AuthActionState> {
  void _previous;
  void _formData;
  const user = await getVerifiedAuthUser();
  if (!user) redirect("/login");
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };
  const { error } = await supabase.auth.signOut({ scope: "others" });
  if (error) {
    logAuthActionError("sign-out", error);
    return {
      kind: "auth-error",
      message: "خروج از نشست‌های دیگر انجام نشد. دوباره تلاش کنید.",
    };
  }
  return { kind: "success", message: "از نشست‌های دیگر خارج شدید." };
}

export async function deleteAccountAction(
  _previous: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const parsed = deleteAccountSchema.safeParse({
    confirmationEmail: formData.get("confirmationEmail"),
  });
  if (!parsed.success) return invalidState(parsed.error);
  const user = await getVerifiedAuthUser();
  if (!user) redirect("/login");
  if (
    parsed.data.confirmationEmail !== (user.email ?? "").trim().toLowerCase()
  ) {
    return {
      kind: "validation",
      message: "ایمیل واردشده با ایمیل حساب یکسان نیست.",
      fieldErrors: { confirmationEmail: ["ایمیل حساب را دقیق وارد کنید."] },
    };
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return { kind: "message", message: notConfiguredMessage() };
  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    logAuthActionError("delete-account", error);
    return {
      kind: "auth-error",
      message: "حذف حساب انجام نشد. دوباره تلاش کنید.",
    };
  }
  const { error: signOutError } = await supabase.auth.signOut({
    scope: "local",
  });
  if (signOutError) logAuthActionError("sign-out", signOutError);
  redirect("/login?accountDeleted=1");
}

export async function signOutAction() {
  const supabase = await createSupabaseServerClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut();
    if (error) logAuthActionError("sign-out", error);
  }
  redirect("/login");
}
