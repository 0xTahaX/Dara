import { describe, expect, it } from "vitest";
import {
  getAccountBalance,
  getTotalBalance,
} from "@/features/accounts/selectors";
import type { Account } from "@/features/accounts/types";
import type { Category } from "@/features/categories/types";
import type { Money } from "@/features/shared/types";
import {
  getExpenseBreakdownByCategory,
  getMonthlyTrend,
  getPeriodTotals,
  getRecentJalaliMonthKeys,
} from "@/features/transactions/selectors";
import type { Transaction } from "@/features/transactions/types";

const money = (amount: number): Money => ({ amount, currency: "IRT" });
const account = (id: string, amount: number): Account => ({
  id,
  name: id,
  type: "bank",
  currency: "IRT",
  openingBalance: money(amount),
});
const category = (id: string, name = id): Category => ({
  id,
  name,
  type: "expense",
  icon: "shopping-bag",
  colorToken: "--chart-1",
});
const income = (
  id: string,
  date: string,
  amount: number,
  accountId = "a",
): Transaction => ({
  id,
  description: id,
  date,
  amount: money(amount),
  accountId,
  categoryId: "salary",
  type: "income",
  status: "active",
});
const expense = (
  id: string,
  date: string,
  amount: number,
  categoryId = "food",
  status: "active" | "void" = "active",
): Transaction => ({
  id,
  description: id,
  date,
  amount: money(amount),
  accountId: "a",
  categoryId,
  type: "expense",
  status,
});
const transfer: Transaction = {
  id: "transfer",
  description: "transfer",
  date: "2026-10-15T12:00:00",
  amount: money(40),
  fromAccountId: "a",
  toAccountId: "b",
  type: "transfer",
  status: "active",
};

describe("integer-money selectors", () => {
  it("updates source and destination balances once for transfers and skips void rows", () => {
    const accounts = [account("a", 100), account("b", 200)];
    const transactions: Transaction[] = [
      income("pay", "2026-10-15T12:00:00", 100),
      expense("meal", "2026-10-15T12:00:00", 30),
      transfer,
      { ...expense("void", "2026-10-15T12:00:00", 1_000), status: "void" },
      income("bonus", "2026-10-15T12:00:00", 50, "b"),
    ];

    expect(getAccountBalance(accounts[0], transactions)).toEqual(money(130));
    expect(getAccountBalance(accounts[1], transactions)).toEqual(money(290));
    expect(getTotalBalance(accounts, transactions)).toEqual(money(420));
  });

  it("totals inclusive Jalali period boundaries without transfers or void transactions", () => {
    const transactions: Transaction[] = [
      income("start", "2026-10-15T12:00:00", 100),
      expense("end", "2026-10-25T12:00:00", 30),
      expense("before", "2026-10-14T12:00:00", 500),
      expense("after", "2026-10-26T12:00:00", 500),
      transfer,
      { ...income("void-income", "2026-10-15T12:00:00", 900), status: "void" },
    ];

    expect(
      getPeriodTotals(transactions, {
        startDate: "1405-07-23",
        endDate: "1405-08-03",
      }),
    ).toEqual({ income: money(100), expense: money(30), net: money(70) });
  });

  it("returns integer zero totals for an empty period and zero-value records", () => {
    expect(
      getPeriodTotals([income("zero", "2026-10-15T12:00:00", 0)], {
        startDate: "1405-08-01",
        endDate: "1405-08-30",
      }),
    ).toEqual({ income: money(0), expense: money(0), net: money(0) });
  });

  it("allocates expense percentages in exact basis points totaling 100 percent", () => {
    const categories = [category("food", "خوراک"), category("home", "خانه")];
    const result = getExpenseBreakdownByCategory(
      [
        expense("one", "2026-10-15T12:00:00", 1, "food"),
        expense("two", "2026-10-15T12:00:00", 2, "home"),
        {
          ...expense("void", "2026-10-15T12:00:00", 100, "food"),
          status: "void",
        },
        transfer,
      ],
      categories,
      { startDate: "1405-07-01", endDate: "1405-07-30" },
    );

    expect(result.total).toEqual(money(3));
    expect(result.items).toEqual([
      {
        category: categories[1],
        amount: money(2),
        percentage: 66.67,
        percentageBasisPoints: 6667n,
      },
      {
        category: categories[0],
        amount: money(1),
        percentage: 33.33,
        percentageBasisPoints: 3333n,
      },
    ]);
    expect(
      result.items.reduce(
        (total, item) => total + item.percentageBasisPoints,
        0n,
      ),
    ).toBe(10_000n);
    expect(
      getExpenseBreakdownByCategory([], categories, {
        startDate: "1405-07-01",
        endDate: "1405-07-30",
      }),
    ).toEqual({ total: money(0), items: [] });
  });

  it("builds month series across Jalali year and month boundaries", () => {
    const months = getRecentJalaliMonthKeys("1405-09", 3);
    expect(months).toEqual(["1405-07", "1405-08", "1405-09"]);
    expect(getRecentJalaliMonthKeys("1405-01", 3)).toEqual([
      "1404-11",
      "1404-12",
      "1405-01",
    ]);

    expect(
      getMonthlyTrend(
        [
          income("july", "2026-10-21T12:00:00", 100),
          expense("august", "2026-10-23T12:00:00", 20),
          income("september", "2026-11-22T12:00:00", 40),
          transfer,
          { ...expense("void", "2026-11-22T12:00:00", 500), status: "void" },
        ],
        months,
      ),
    ).toEqual([
      { month: "1405-07", income: 100, expense: 0 },
      { month: "1405-08", income: 0, expense: 20 },
      { month: "1405-09", income: 40, expense: 0 },
    ]);
  });
});
