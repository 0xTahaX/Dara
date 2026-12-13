import { describe, expect, it } from "vitest";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import {
  getAccountBalance,
  getTotalBalance,
} from "@/features/accounts/selectors";
import { MOCK_CATEGORIES } from "@/features/categories/mock-data";
import { getBestMonth, getSavingsRate } from "@/features/reports/selectors";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import {
  getExpenseBreakdownByCategory,
  getMonthlyTrend,
  getPeriodTotals,
  getRecentJalaliMonthKeys,
} from "@/features/transactions/selectors";

const periods = {
  latestMonth: { startDate: "1405-09-01", endDate: "1405-09-31" },
  priorMonth: { startDate: "1405-08-01", endDate: "1405-08-31" },
  previousQuarter: { startDate: "1405-04-01", endDate: "1405-06-31" },
  fullFixture: { startDate: "1404-10-01", endDate: "1405-09-31" },
} as const;

function currentFinancialOutputs() {
  const balances = MOCK_ACCOUNTS.map((account) => ({
    id: account.id,
    ...getAccountBalance(account, MOCK_TRANSACTIONS),
  }));
  const totalBalance = getTotalBalance(MOCK_ACCOUNTS, MOCK_TRANSACTIONS);
  const totals = Object.fromEntries(
    Object.entries(periods).map(([name, period]) => [
      name,
      getPeriodTotals(MOCK_TRANSACTIONS, period),
    ]),
  );
  const latestBreakdown = getExpenseBreakdownByCategory(
    MOCK_TRANSACTIONS,
    MOCK_CATEGORIES,
    periods.latestMonth,
  );
  const monthKeys = getRecentJalaliMonthKeys("1405-09", 12);
  const monthlySeries = getMonthlyTrend(MOCK_TRANSACTIONS, monthKeys);
  const latestTotals = getPeriodTotals(MOCK_TRANSACTIONS, periods.latestMonth);

  return {
    accountBalances: balances,
    totalBalance,
    periodTotals: totals,
    latestExpenseBreakdown: {
      total: latestBreakdown.total,
      items: latestBreakdown.items.map(({ category, amount, percentage }) => ({
        categoryId: category.id,
        amount,
        percentage,
      })),
    },
    dashboard: {
      currentMonthTotals: latestTotals,
      savingsRate: getSavingsRate(latestTotals.income, latestTotals.net),
      bestMonth: getBestMonth(monthlySeries),
      monthlySeries,
      expenseBreakdown: latestBreakdown.items.map(
        ({ category, amount, percentage }) => ({
          categoryId: category.id,
          amount,
          percentage,
        }),
      ),
    },
  };
}

describe("Phase 5-A characterization: existing financial selector outputs", () => {
  it("locks existing account, period, breakdown, series and dashboard figures", () => {
    expect(currentFinancialOutputs()).toMatchSnapshot();
  });
});
