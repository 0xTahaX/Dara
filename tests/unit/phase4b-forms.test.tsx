// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AssetCreateDialog } from "@/features/assets/asset-create-dialog";
import {
  DebtDetailsDialog,
  DebtPaymentDialog,
} from "@/features/debts/debt-dialogs";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/assets", () => ({
  createAssetAction: vi.fn().mockResolvedValue({ ok: true, id: "asset-id" }),
}));
vi.mock("@/app/actions/debts", () => ({
  createDebtAction: vi.fn().mockResolvedValue({ ok: true, result: "debt-id" }),
  updateDebtAction: vi.fn().mockResolvedValue({ ok: true, result: "debt-id" }),
  addDebtPaymentAction: vi
    .fn()
    .mockResolvedValue({ ok: true, result: "payment-id" }),
  addDebtChargeAction: vi
    .fn()
    .mockResolvedValue({ ok: true, result: "charge-id" }),
}));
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
  await user.click(
    within(dialog).getByRole("button", { name: new RegExp(label) }),
  );
  await user.click(await screen.findByRole("button", { name: "امروز" }));
}

describe("Phase 4-B forms", () => {
  it("submits a non-cash asset and its initial valuation through the action", async () => {
    const user = userEvent.setup();
    render(<AssetCreateDialog today={getTodayIsoDate()} isMockData={false} />);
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
      within(dialog).getByLabelText("ارزش فعلی (تومان)"),
      "123456",
    );
    await pickToday(user, dialog, "تاریخ ارزش‌گذاری");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت دارایی" }),
    );
    const { createAssetAction } = await import("@/app/actions/assets");
    await waitFor(() =>
      expect(createAssetAction).toHaveBeenCalledWith(
        expect.objectContaining({
          name: "دارایی آزمایشی",
          category: "investment",
          amountMinor: "123456",
          costBasisMinor: "0",
          valuedOn: getTodayIsoDate(),
        }),
      ),
    );
    expect(isIsoDate(getTodayIsoDate())).toBe(true);
  });

  it("creates a real debt through the form with an optional selected due date", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <DebtDetailsDialog
        today={getTodayIsoDate()}
        open
        onOpenChange={onOpenChange}
      />,
    );
    const dialog = await screen.findByRole("dialog", {
      name: "ثبت بدهی یا طلب",
    });
    await user.type(within(dialog).getByLabelText("طرف حساب"), "شخص نمونه");
    await user.type(
      within(dialog).getByLabelText("مبلغ اصل بدهی (تومان)"),
      "450000",
    );
    await pickToday(user, dialog, "تاریخ سررسید");
    await user.click(within(dialog).getByRole("button", { name: "ثبت بدهی" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(
      (await import("@/app/actions/debts")).createDebtAction,
    ).toHaveBeenCalledWith({
      direction: "i_owe",
      counterparty: "شخص نمونه",
      principalMinor: "450000",
      dueDate: getTodayIsoDate(),
      reminderDays: null,
      rateBasisPoints: null,
      note: null,
    });
  });

  it("submits a payment with account, date and stable request key", async () => {
    const user = userEvent.setup();
    const accountId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    render(
      <DebtPaymentDialog
        debt={sampleDebt}
        accounts={[
          { id: accountId, name: "حساب نقدی", type: "cash", currency: "IRT" },
        ]}
        remaining={40_000}
        today={getTodayIsoDate()}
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
    await pickToday(user, dialog, "تاریخ پرداخت بدهی");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت پرداخت" }),
    );
    const actions = await import("@/app/actions/debts");
    expect(actions.addDebtPaymentAction).toHaveBeenCalledWith(
      expect.objectContaining({
        debtId: sampleDebt.id,
        amountMinor: "12500",
        accountId,
        paidOn: getTodayIsoDate(),
        idempotencyKey: expect.any(String),
      }),
    );
  });

  it("reuses the payment idempotency key after an uncertain failure", async () => {
    const user = userEvent.setup();
    const actions = await import("@/app/actions/debts");
    vi.mocked(actions.addDebtPaymentAction)
      .mockReset()
      .mockResolvedValueOnce({
        ok: false,
        message: "پاسخ نامشخص؛ دوباره تلاش کنید.",
      })
      .mockResolvedValueOnce({
        ok: true,
        result: { paymentId: "payment", transactionId: "transaction" },
      });
    render(
      <DebtPaymentDialog
        debt={sampleDebt}
        accounts={[
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            name: "حساب نقدی",
            type: "cash",
            currency: "IRT",
          },
        ]}
        remaining={40_000}
        today={getTodayIsoDate()}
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
    const submit = within(dialog).getByRole("button", { name: "ثبت پرداخت" });
    await user.click(submit);
    expect(
      await within(dialog).findByText("پاسخ نامشخص؛ دوباره تلاش کنید."),
    ).toBeInTheDocument();
    await user.click(submit);
    await waitFor(() =>
      expect(actions.addDebtPaymentAction).toHaveBeenCalledTimes(2),
    );
    const firstKey = vi.mocked(actions.addDebtPaymentAction).mock.calls[0]?.[0];
    const secondKey = vi.mocked(actions.addDebtPaymentAction).mock
      .calls[1]?.[0];
    expect(firstKey).toMatchObject({ idempotencyKey: expect.any(String) });
    expect(secondKey).toMatchObject({
      idempotencyKey: (firstKey as { idempotencyKey: string }).idempotencyKey,
    });
  });

  it("surfaces Persian errors for zero and excessive debt payments", async () => {
    const user = userEvent.setup();
    render(
      <DebtPaymentDialog
        debt={sampleDebt}
        accounts={[
          {
            id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
            name: "حساب نقدی",
            type: "cash",
            currency: "IRT",
          },
        ]}
        remaining={40_000}
        today={getTodayIsoDate()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "ثبت پرداخت" }));
    const dialog = await screen.findByRole("dialog", {
      name: "ثبت پرداخت برای طرف نمونه",
    });
    await user.type(within(dialog).getByLabelText("مبلغ پرداخت (تومان)"), "0");
    await pickToday(user, dialog, "تاریخ پرداخت بدهی");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت پرداخت" }),
    );
    expect(
      await within(dialog).findByText("مبلغ باید بیشتر از صفر باشد."),
    ).toBeInTheDocument();
    const amount = within(dialog).getByLabelText("مبلغ پرداخت (تومان)");
    await user.clear(amount);
    await user.type(amount, "45000");
    await user.click(
      within(dialog).getByRole("button", { name: "ثبت پرداخت" }),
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
