// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
vi.mock("@/app/actions/installments", () => ({
  createInstallmentPlanAction: vi.fn(),
  payInstallmentAction: vi.fn(),
  voidInstallmentPaymentAction: vi.fn(),
  cancelInstallmentPlanAction: vi.fn(),
  updateInstallmentDetailsAction: vi.fn(),
  updateInstallmentScheduleAction: vi.fn(),
}));
import { InstallmentsPageClient } from "@/features/installments/installments-page-client";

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
    await user.click(screen.getByRole("button", { name: "افزودن خرید قسطی" }));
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
});
