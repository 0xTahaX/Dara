// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DebtsPageClient } from "@/features/debts/debts-page-client";
import type { Debt } from "@/features/debts/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/debts", () => ({
  createDebtAction: vi.fn(),
  updateDebtAction: vi.fn(),
  addDebtPaymentAction: vi.fn(),
  addDebtChargeAction: vi.fn(),
  voidDebtPaymentAction: vi.fn(),
  voidDebtChargeAction: vi.fn(),
  archiveDebtAction: vi.fn(),
}));
afterEach(() => cleanup());

const debt: Debt = {
  id: "11111111-1111-4111-8111-111111111111",
  direction: "i_owe",
  counterparty: "همکار",
  totalAmount: { amount: 5_000, currency: "IRT" },
  dueDate: null,
  note: null,
  charges: [
    {
      id: "charge-1",
      type: "interest",
      date: "2026-12-01",
      amount: { amount: 200, currency: "IRT" },
      note: null,
      status: "active",
      voidedAt: null,
      voidReason: null,
    },
  ],
  payments: [
    {
      id: "payment-1",
      date: "2026-12-02",
      amount: { amount: 500, currency: "IRT" },
      status: "active",
    },
  ],
};

describe("connected debts page", () => {
  it("shows computed principal, charge, payment and remaining consistently without the sample badge", () => {
    render(<DebtsPageClient debts={[debt]} accounts={[]} today="2026-12-07" />);
    expect(
      screen.getByRole("heading", { name: "بدهی‌ها" }),
    ).toBeInTheDocument();
    expect(screen.queryByText("داده نمایشی")).not.toBeInTheDocument();
    expect(screen.getAllByText("۴٬۷۰۰").length).toBeGreaterThan(0);
    expect(screen.getByText("بدون سررسید")).toBeInTheDocument();
    expect(screen.getByText(/حساب تومانی/)).toBeInTheDocument();
  });

  it("shows an archived record only after toggling the archive list", async () => {
    const user = userEvent.setup();
    const archived = {
      ...debt,
      archivedAt: "2026-12-06T10:00:00Z",
      archiveReason: "تسویه",
    };
    render(
      <DebtsPageClient debts={[archived]} accounts={[]} today="2026-12-07" />,
    );
    expect(screen.queryByText("همکار")).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: /نمایش بایگانی‌شده‌ها/ }),
    );
    expect(screen.getByText("همکار")).toBeInTheDocument();
    expect(screen.getByText("بایگانی‌شده")).toBeInTheDocument();
  });
});
