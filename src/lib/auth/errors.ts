type AuthErrorLike = { code?: string | null; message?: string | null };

const invalidCredentials = "ایمیل یا رمز عبور اشتباه است.";

// Maps provider errors to stable Persian copy without exposing raw responses.
export function mapSupabaseAuthError(
  error: AuthErrorLike,
  context: "login" | "signup" | "reset" | "default" = "default",
) {
  const code = (error.code ?? "").toLowerCase();
  const message = (error.message ?? "").toLowerCase();
  const combined = `${code} ${message}`;

  if (
    context === "login" &&
    /invalid_credentials|invalid login credentials|user not found/.test(
      combined,
    )
  ) {
    return invalidCredentials;
  }
  if (/email_not_confirmed|email not confirmed/.test(combined)) {
    return "ایمیل شما هنوز تأیید نشده است. ایمیل خود را بررسی کنید.";
  }
  if (
    context === "signup" &&
    /user_already_exists|email_exists|already registered|already been registered/.test(
      combined,
    )
  ) {
    return "برای این ایمیل قبلاً حسابی ساخته شده است. وارد شوید یا رمز را بازیابی کنید.";
  }
  if (/weak_password|password should be|password is too weak/.test(combined)) {
    return "رمز عبور انتخاب‌شده ضعیف است. رمز دیگری انتخاب کنید.";
  }
  if (
    /rate_limit|over_request_rate_limit|over_email_send_rate_limit|too many requests|429/.test(
      combined,
    )
  ) {
    return "درخواست‌های زیادی فرستاده‌اید. کمی بعد دوباره تلاش کنید.";
  }
  if (/fetch failed|network|timeout|econn|failed to fetch/.test(combined)) {
    return "ارتباط با سرویس ورود برقرار نشد. اتصال اینترنت را بررسی کنید و دوباره تلاش کنید.";
  }
  if (context === "login") return invalidCredentials;
  if (context === "signup")
    return "ساخت حساب انجام نشد. اطلاعات را بررسی و دوباره تلاش کنید.";
  if (context === "reset") return "تغییر رمز عبور انجام نشد. دوباره تلاش کنید.";
  return "درخواست انجام نشد. دوباره تلاش کنید.";
}
