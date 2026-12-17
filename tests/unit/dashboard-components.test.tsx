// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardClient } from "@/features/dashboard/dashboard-client";
import type { Transaction } from "@/features/transactions/types";

afterEach(() => cleanup());

const recent: Transaction = {
  id: "recent-income",
  type: "income",
  status: "active",
  date: "2026-12-07",
  description: "واریز آزمایشی",
  accountId: "account-1",
  categoryId: "category-income",
  amount: { amount: 125_000, currency: "IRT" },
};

function renderDashboard() {
  return render(
    <DashboardClient
      userName="کاربر آزمایشی"
      today="۱۶ آذر ۱۴۰۵"
      totalBalance={{ amount: 900_000, currency: "IRT" }}
      monthTotals={{
        income: { amount: 300_000, currency: "IRT" },
        expense: { amount: 100_000, currency: "IRT" },
        net: { amount: 200_000, currency: "IRT" },
      }}
      trend={[
        { month: "1405-10", income: 300_000, expense: 100_000 },
        { month: "1405-09", income: 250_000, expense: 80_000 },
        { month: "1405-08", income: 200_000, expense: 75_000 },
      ]}
      expenseBreakdown={{
        total: { amount: 100_000, currency: "IRT" },
        items: [],
      }}
      recentTransactions={[recent]}
      categories={[]}
      goals={[]}
      goalSavings={{ amount: 50_000, currency: "IRT" }}
    />,
  );
}

describe("dashboard aggregate-backed view", () => {
  it("renders financial summaries and recent ledger activity", () => {
    renderDashboard();

    expect(
      screen.getByRole("heading", { name: "داشبورد", level: 1 }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("سلام کاربر آزمایشی، خلاصه دفتر مالی شما."),
    ).toBeVisible();
    expect(screen.getByText("موجودی حساب‌های تومانی")).toBeVisible();
    expect(screen.getByText("درآمد این ماه")).toBeVisible();
    expect(screen.getByText("هزینه این ماه")).toBeVisible();
    expect(screen.getByText("واریز آزمایشی")).toBeVisible();
    expect(screen.getByRole("link", { name: /مشاهده همه/ })).toHaveAttribute(
      "href",
      "/transactions",
    );
  });

  it("supports selecting dashboard trend periods", async () => {
    const user = userEvent.setup();
    renderDashboard();

    const year = screen.getByRole("button", { name: "سالانه" });
    await user.click(year);
    expect(year).toHaveAttribute("data-state", "active");
  });
});
