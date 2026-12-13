// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssetCreateDialog } from "@/features/assets/asset-create-dialog";
import {
  DebtCreateDialog,
  DebtPaymentDialog,
} from "@/features/debts/debt-dialogs";
import { ProfileForm } from "@/features/profile/profile-page-client";
import { getTodayIsoDate, isIsoDate } from "@/lib/format/jalali-date";
import type { Debt } from "@/features/debts/types";
import type { Profile } from "@/features/profile/types";

afterEach(() => cleanup());

const sampleDebt: Debt = {
  id: "form-test-debt",
  direction: "i_owe",
  counterparty: "طرف نمونه",
  totalAmount: { amount: 50_000, currency: "IRT" },
  dueDate: "2027-01-10",
  payments: [
    {
      id: "payment-1",
      date: "2026-11-01",
      amount: { amount: 10_000, currency: "IRT" },
    },
  ],
};
const sampleProfile: Profile = {
  fullName: "نام نمونه",
  email: "sample@example.test",
  phone: "۰۹۱۲۰۰۰۰۰۰۰۰",
  role: "کاربر نمونه",
};

async function pickToday(
  user: ReturnType<typeof userEvent.setup>,
  dialog: HTMLElement,
  label: string,
) {
  await user.click(within(dialog).getByRole("button", { name: label }));
  await user.click(await screen.findByRole("button", { name: "امروز" }));
}

describe("Phase 4-B forms", () => {
  it("validates an asset with a MoneyInput amount and picker date", async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    render(<AssetCreateDialog onPreview={onPreview} />);
    await user.click(
      screen.getByRole("button", { name: "افزودن دارایی جدید" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "افزودن دارایی جدید",
    });
    await user.type(
      within(dialog).getByLabelText("نام دارایی"),
      "دارایی آزمایشی",
    );
    await user.type(
      within(dialog).getByLabelText("ارزش نمونه (تومان)"),
      "123456",
    );
    await pickToday(user, dialog, "تاریخ ثبت");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت نمایشی" }),
    );
    expect(onPreview).toHaveBeenCalledWith({
      name: "دارایی آزمایشی",
      category: "investment",
      amount: 123456,
      date: getTodayIsoDate(),
    });
    expect(isIsoDate(onPreview.mock.calls[0][0].date)).toBe(true);
  });

  it("validates a new debt with an amount and selected due date", async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    render(<DebtCreateDialog onPreview={onPreview} />);
    await user.click(screen.getByRole("button", { name: "افزودن بدهی/طلب" }));
    const dialog = await screen.findByRole("dialog", {
      name: "افزودن بدهی/طلب",
    });
    await user.type(within(dialog).getByLabelText("طرف حساب"), "شخص نمونه");
    await user.type(within(dialog).getByLabelText("مبلغ کل (تومان)"), "450000");
    await pickToday(user, dialog, "تاریخ سررسید");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت نمایشی" }),
    );
    expect(onPreview).toHaveBeenCalledWith({
      direction: "i_owe",
      counterparty: "شخص نمونه",
      totalAmount: 450000,
      dueDate: getTodayIsoDate(),
      note: "",
    });
  });

  it("validates a UI-only payment with a selected date and MoneyInput", async () => {
    const user = userEvent.setup();
    const onPreview = vi.fn();
    render(
      <DebtPaymentDialog
        debt={sampleDebt}
        payments={sampleDebt.payments}
        remaining={40_000}
        onPreview={onPreview}
      />,
    );
    await user.click(screen.getByRole("button", { name: "ثبت پرداخت" }));
    const dialog = await screen.findByRole("dialog", {
      name: "ثبت پرداخت برای طرف نمونه",
    });
    await user.type(
      within(dialog).getByLabelText("مبلغ پرداخت (تومان)"),
      "12500",
    );
    await pickToday(user, dialog, "تاریخ پرداخت");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت پرداخت نمایشی" }),
    );
    expect(onPreview).toHaveBeenCalledWith({
      amount: 12500,
      date: getTodayIsoDate(),
    });
  });

  it("surfaces Persian errors for zero and excessive debt payments", async () => {
    const user = userEvent.setup();
    render(
      <DebtPaymentDialog
        debt={sampleDebt}
        payments={sampleDebt.payments}
        remaining={40_000}
      />,
    );
    await user.click(screen.getByRole("button", { name: "ثبت پرداخت" }));
    const dialog = await screen.findByRole("dialog", {
      name: "ثبت پرداخت برای طرف نمونه",
    });
    await user.type(within(dialog).getByLabelText("مبلغ پرداخت (تومان)"), "0");
    await pickToday(user, dialog, "تاریخ پرداخت");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت پرداخت نمایشی" }),
    );
    expect(
      await within(dialog).findByText("مبلغ پرداخت باید بیشتر از صفر باشد."),
    ).toBeInTheDocument();
    const amount = within(dialog).getByLabelText("مبلغ پرداخت (تومان)");
    await user.clear(amount);
    await user.type(amount, "45000");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت پرداخت نمایشی" }),
    );
    expect(
      await within(dialog).findByText(
        "مبلغ پرداخت نمی‌تواند از ماندهٔ بدهی بیشتر باشد.",
      ),
    ).toBeInTheDocument();
  });

  it("keeps account email read-only and submits only the display name", async () => {
    const user = userEvent.setup();
    const updateAction = vi.fn().mockResolvedValue({
      kind: "success",
      message: "نام پروفایل ذخیره شد.",
    });
    render(<ProfileForm profile={sampleProfile} action={updateAction} />);
    expect(screen.getByLabelText("ایمیل")).toHaveAttribute("readonly");
    await user.clear(screen.getByLabelText("نام و نام خانوادگی"));
    await user.type(
      screen.getByLabelText("نام و نام خانوادگی"),
      "نام ویرایش‌شده",
    );
    await user.click(screen.getByRole("button", { name: "ذخیرهٔ نام" }));
    expect(updateAction).toHaveBeenCalledWith(undefined, expect.any(FormData));
    const submittedData = updateAction.mock.calls[0][1] as FormData;
    expect(submittedData.get("fullName")).toBe("نام ویرایش‌شده");
    expect(submittedData.get("email")).toBeNull();
  });
});
