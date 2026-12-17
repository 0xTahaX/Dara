// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const actions = vi.hoisted(() => ({
  changePasswordAction: vi.fn(async () => ({
    kind: "success" as const,
    message: "رمز عبور تغییر کرد.",
  })),
  updateProfileAction: vi.fn(async () => ({
    kind: "success" as const,
    message: "نام پروفایل ذخیره شد.",
  })),
  deleteAccountAction: vi.fn(async () => ({
    kind: "success" as const,
    message: "حساب حذف شد.",
  })),
  signOutOtherSessionsAction: vi.fn(async () => ({
    kind: "success" as const,
    message: "از نشست‌های دیگر خارج شدید.",
  })),
}));

vi.mock("@/app/actions/auth", () => actions);

import { ProfilePageClient } from "@/features/profile/profile-page-client";
import type { Profile } from "@/features/profile/types";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const profile: Profile = {
  fullName: "کاربر آزمایشی",
  email: "person@example.test",
  role: "حساب شخصی",
  locale: "fa-IR",
  timezone: "Asia/Tehran",
  baseCurrencyCode: "IRT",
};

describe("profile security controls", () => {
  it("exposes current-password, other-session, and account-deletion controls", async () => {
    const user = userEvent.setup();
    render(<ProfilePageClient profile={profile} />);

    expect(screen.getByLabelText("رمز عبور فعلی")).toBeVisible();
    expect(screen.getByLabelText("رمز عبور جدید")).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "خروج از نشست‌های دیگر" }),
    );
    expect(actions.signOutOtherSessionsAction).toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "حذف حساب" }));
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.getByText("person@example.test")).toBeVisible();
    expect(screen.getByText(/برگشت‌ناپذیر است/)).toBeVisible();
    expect(screen.getByLabelText("ایمیل حساب")).toBeVisible();
  });

  it("submits the typed email to the account-deletion action", async () => {
    const user = userEvent.setup();
    render(<ProfilePageClient profile={profile} />);
    await user.click(screen.getByRole("button", { name: "حذف حساب" }));
    await user.type(screen.getByLabelText("ایمیل حساب"), profile.email);
    await user.click(screen.getByRole("button", { name: "حذف دائمی حساب" }));

    expect(await screen.findByRole("status")).toHaveTextContent("حساب حذف شد.");
    expect(actions.deleteAccountAction).toHaveBeenCalledWith(
      undefined,
      expect.any(FormData),
    );
  });
});
