// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const routerMock = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routerMock }));

import ReportsLoading from "@/app/(app)/reports/loading";
import ReportsError from "@/app/(app)/reports/error";
import { ReportsPageClient } from "@/features/reports/reports-page-client";
import type { ReportPageData } from "@/features/reports/loader";
import type { Goal } from "@/features/goals/types";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const liveGoal: Goal = {
  id: "goal-live",
  title: "هدف واقعی",
  targetAmount: { amount: 10_000_000, currency: "IRT" },
  currentAmount: { amount: 2_500_000, currency: "IRT" },
  remainingAmount: { amount: 7_500_000, currency: "IRT" },
  savedThisMonth: { amount: 2_500_000, currency: "IRT" },
  progressBp: 2500,
  completed: false,
  startDate: "2026-12-01T12:00:00",
  dueDate: "2027-06-01T12:00:00",
  priority: "high",
  status: "in_progress",
  icon: "car",
  gradient: "green",
  contributions: [],
};

const data: ReportPageData = {
  period: "3m",
  from: "2025-01-20",
  to: "2025-03-20",
  totals: { incomeMinor: "0", expenseMinor: "0", netMinor: "-250" },
  savingsRateBp: null,
  trend: [
    { month: "1403-10", incomeMinor: "0", expenseMinor: "0" },
    { month: "1403-11", incomeMinor: "0", expenseMinor: "0" },
    { month: "1403-12", incomeMinor: "0", expenseMinor: "0" },
  ],
  breakdown: [],
  netBalanceMinor: "-250",
  accountBalances: [
    { accountId: "a", name: "حساب آزمایشی", balanceMinor: "-250" },
  ],
  bestMonth: null,
  hasTransactions: false,
  hasOtherCurrencies: false,
  goals: [],
};

describe("reports page states and URL controls", () => {
  it("renders a loading skeleton", () => {
    const { container } = render(<ReportsLoading />);
    expect(
      container.querySelectorAll('[aria-hidden="true"]').length,
    ).toBeGreaterThanOrEqual(4);
  });

  it("shows an actionable empty state and preserves negative signs", () => {
    render(<ReportsPageClient data={data} />);
    expect(
      screen.getByText("هنوز تراکنشی در این بازه ثبت نشده است"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "رفتن به ثبت تراکنش" }),
    ).toHaveAttribute("href", "/transactions");
    expect(screen.queryByText("داده نمایشی")).not.toBeInTheDocument();
    expect(screen.getAllByText("−۲۵۰").length).toBeGreaterThan(0);
  });

  it("renders an authenticated goal summary without a mock-data badge", () => {
    render(<ReportsPageClient data={{ ...data, goals: [liveGoal] }} />);
    expect(screen.getByText("هدف واقعی")).toBeInTheDocument();
    expect(screen.getByText("۲۵٪")).toBeInTheDocument();
    expect(screen.getByText("در مسیر")).toBeInTheDocument();
    expect(screen.queryByText("نمونه")).not.toBeInTheDocument();
  });

  it("does not show a transaction-cap notice for aggregate-backed reports", () => {
    render(<ReportsPageClient data={{ ...data, hasTransactions: true }} />);
    expect(screen.queryByText(/۵٬۰۰۰ تراکنش/)).not.toBeInTheDocument();
  });

  it("updates the shareable report period in the URL", async () => {
    const user = userEvent.setup();
    render(<ReportsPageClient data={data} />);
    expect(screen.getByRole("button", { name: "۳ ماه" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const period = screen.getByRole("button", { name: "۶ ماه" });
    expect(period).toHaveAttribute("aria-pressed", "false");
    await user.click(period);
    expect(routerMock.push).toHaveBeenCalledWith("/reports?period=6m", {
      scroll: false,
    });
  });

  it("offers a retry action in the report error state", () => {
    const reset = vi.fn();
    const logSpy = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    render(
      <ReportsError
        error={new Error("private backend details")}
        reset={reset}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "تلاش مجدد" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByText("private backend details"),
    ).not.toBeInTheDocument();
    logSpy.mockRestore();
  });
});
