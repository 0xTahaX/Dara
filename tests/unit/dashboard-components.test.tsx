// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DashboardClient } from "@/features/dashboard/dashboard-client";
import type { Transaction } from "@/features/transactions/types";
import type { InAppNotification } from "@/features/notes/types";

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

function renderDashboard(reminders: InAppNotification[] = []) {
  return render(
    <DashboardClient
      userName="کاربر آزمایشی"
      today="۱۶ آذر ۱۴۰۵"
      reminders={reminders}
      setupProgress={{ hasAccount: true, hasTransaction: true, hasGoal: false }}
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
    expect(screen.getByRole("heading", { name: "شروع سریع" })).toBeVisible();
    expect(screen.getByText("۲ از ۳ کامل")).toBeVisible();
    expect(screen.getByText("واریز آزمایشی")).toBeVisible();
    expect(screen.getByRole("link", { name: /مشاهده همه/ })).toHaveAttribute(
      "href",
      "/transactions",
    );
  });

  it("surfaces due reminders with links to their owning sections", () => {
    renderDashboard([
      {
        id: "due-1",
        type: "installment_due",
        debtId: null,
        installmentId: "installment-1",
        dueDate: "2026-12-09",
        title: "قسط نزدیک است",
        body: "سررسید به‌زودی",
        readAt: null,
        createdAt: "2026-12-07T00:00:00Z",
      },
    ]);
    expect(screen.getByText("قسط نزدیک است")).toBeVisible();
    expect(screen.getByRole("link", { name: /قسط نزدیک است/ })).toHaveAttribute(
      "href",
      "/installments",
    );
    expect(
      screen.getByRole("link", { name: "همهٔ یادآوری‌ها" }),
    ).toHaveAttribute("href", "/notes");
  });

  it("supports selecting dashboard trend periods", async () => {
    const user = userEvent.setup();
    renderDashboard();

    const year = screen.getByRole("button", { name: "سالانه" });
    await user.click(year);
    expect(year).toHaveAttribute("data-state", "active");
  });
});
