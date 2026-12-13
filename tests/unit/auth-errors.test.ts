import { describe, expect, it } from "vitest";
import { mapSupabaseAuthError } from "@/lib/auth/errors";

describe("Supabase auth error messages", () => {
  it("keeps login credential failures generic", () => {
    expect(mapSupabaseAuthError({ code: "invalid_credentials" }, "login")).toBe(
      "ایمیل یا رمز عبور اشتباه است.",
    );
  });

  it("maps registration, password, confirmation, rate and network errors", () => {
    expect(
      mapSupabaseAuthError({ code: "user_already_exists" }, "signup"),
    ).toContain("قبلاً");
    expect(mapSupabaseAuthError({ code: "weak_password" })).toContain("ضعیف");
    expect(
      mapSupabaseAuthError({ code: "email_not_confirmed" }, "login"),
    ).toContain("تأیید");
    expect(
      mapSupabaseAuthError({ code: "over_email_send_rate_limit" }),
    ).toContain("درخواست‌های زیادی");
    expect(mapSupabaseAuthError({ message: "Failed to fetch" })).toContain(
      "اتصال اینترنت",
    );
  });
});
