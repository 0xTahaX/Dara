// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/app/actions/installments", () => ({
  createInstallmentPlanAction: vi.fn(),
  payInstallmentAction: vi.fn(),
  voidInstallmentPaymentAction: vi.fn(),
  cancelInstallmentPlanAction: vi.fn(),
  updateInstallmentDetailsAction: vi.fn(),
  updateInstallmentScheduleAction: vi.fn(),
}));
import { InstallmentsPageClient } from "@/features/installments/installments-page-client";
import { cancelInstallmentPlanAction } from "@/app/actions/installments";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function clickEnabledButton(name: string) {
  const button = screen
    .getAllByRole("button", { name })
    .find((candidate) => !candidate.hasAttribute("disabled"));
  if (!button) throw new Error(`No enabled button named ${name}`);
  return button;
}

const account = {
  id: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
  name: "حساب تومانی آزمایشی",
  type: "bank" as const,
  currency: "IRT" as const,
};

function renderEmptyPage(isMockData = false) {
  return render(
    <InstallmentsPageClient
      plans={[]}
      installments={[]}
      payments={[]}
      accounts={[account]}
      today="2026-12-07"
      isMockData={isMockData}
    />,
  );
}

describe("installments page UI", () => {
  it("offers the real account selector for a nonzero prepayment", async () => {
    const user = userEvent.setup();
    renderEmptyPage();
    await user.click(clickEnabledButton("افزودن خرید قسطی"));
    fireEvent.change(screen.getByLabelText("پیش‌پرداخت"), {
      target: { value: "۱۰۰" },
    });
    expect(
      await screen.findByText("حساب پرداخت پیش‌پرداخت"),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("combobox"));
    expect(
      await screen.findByRole("option", { name: account.name }),
    ).toBeInTheDocument();
  });

  it("marks CI data as preview and prevents mutation controls", () => {
    renderEmptyPage(true);
    expect(screen.getByText("پیش‌نمایش CI")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "افزودن خرید قسطی" }),
    ).toBeDisabled();
  });

  it("shows exact live schedule amounts and Jalali due dates in the add dialog", async () => {
    const user = userEvent.setup();
    renderEmptyPage();
    await user.click(clickEnabledButton("افزودن خرید قسطی"));
    fireEvent.change(screen.getByLabelText("مبلغ کل"), {
      target: { value: "6000000" },
    });
    fireEvent.change(screen.getByLabelText("پیش‌پرداخت"), {
      target: { value: "1000000" },
    });
    fireEvent.change(screen.getByLabelText("تعداد اقساط"), {
      target: { value: "3" },
    });

    expect(await screen.findByText("پیش‌نمایش ۳ قسط")).toBeInTheDocument();
    expect(screen.getAllByText("۱٬۶۶۶٬۶۶۷ تومان")).toHaveLength(2);
    expect(screen.getByText("۱٬۶۶۶٬۶۶۶ تومان")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });

  it("shows account guidance and permits only zero-prepayment plans without an IRT account", async () => {
    const user = userEvent.setup();
    render(
      <InstallmentsPageClient
        plans={[]}
        installments={[]}
        payments={[]}
        accounts={[]}
        today="2026-12-07"
      />,
    );
    expect(
      screen.getByRole("link", { name: "حساب تومانی بسازید" }),
    ).toHaveAttribute("href", "/accounts");
    await user.click(clickEnabledButton("افزودن خرید قسطی"));
    const submit = screen.getByRole("button", { name: "ثبت طرح اقساط" });
    expect(submit).toBeEnabled();
    fireEvent.change(screen.getByLabelText("مبلغ کل"), {
      target: { value: "1000" },
    });
    fireEvent.change(screen.getByLabelText("پیش‌پرداخت"), {
      target: { value: "100" },
    });
    expect(submit).toBeDisabled();
  });

  it("shows a Persian no-account hint and disables quick-pay submission", () => {
    const plan = {
      id: "plan-test",
      title: "خرید آزمایشی",
      store: "فروشگاه",
      totalAmount: { amount: 1000, currency: "IRT" as const },
      prepayment: { amount: 0, currency: "IRT" as const },
      prepaymentTransactionId: null,
      installmentCount: 1,
      startDate: "2026-12-07T12:00:00",
      status: "active" as const,
    };
    const installment = {
      id: "installment-test",
      planId: plan.id,
      dueDate: "2026-12-07T12:00:00",
      amount: { amount: 1000, currency: "IRT" as const },
      paidAmount: { amount: 0, currency: "IRT" as const },
      status: "pending" as const,
    };
    render(
      <InstallmentsPageClient
        plans={[plan]}
        installments={[installment]}
        payments={[]}
        accounts={[]}
        today="2026-12-07"
      />,
    );
    expect(
      screen.getAllByRole("link", { name: "حساب تومانی بسازید" })[0],
    ).toHaveAttribute("href", "/accounts");
    expect(screen.getByRole("button", { name: "ثبت پرداخت" })).toBeDisabled();
  });

  it("opens reason confirmation dialogs and shows mutation errors inside them", async () => {
    const user = userEvent.setup();
    vi.mocked(cancelInstallmentPlanAction).mockResolvedValue({
      ok: false,
      message: "خطای آزمایشی لغو",
    });
    const plan = {
      id: "plan-test",
      title: "خرید آزمایشی",
      store: "فروشگاه",
      totalAmount: { amount: 1000, currency: "IRT" as const },
      prepayment: { amount: 0, currency: "IRT" as const },
      prepaymentTransactionId: null,
      installmentCount: 1,
      startDate: "2026-12-07T12:00:00",
      status: "active" as const,
    };
    render(
      <InstallmentsPageClient
        plans={[plan]}
        installments={[
          {
            id: "installment-for-cancel",
            planId: plan.id,
            dueDate: "2027-01-07T12:00:00",
            amount: { amount: 1000, currency: "IRT" as const },
            paidAmount: { amount: 0, currency: "IRT" as const },
            status: "pending" as const,
          },
        ]}
        payments={[]}
        accounts={[account]}
        today="2026-12-07"
      />,
    );
    await user.click(screen.getByRole("button", { name: "لغو طرح" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByLabelText("دلیل (اختیاری)")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "تأیید" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "خطای آزمایشی لغو",
    );
    expect(cancelInstallmentPlanAction).toHaveBeenCalledWith(
      expect.objectContaining({ planId: plan.id, reason: "" }),
    );
  });
});
