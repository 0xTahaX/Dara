import type { Money } from "@/features/shared/types";
import type { Category } from "@/features/categories/types";
import { percentBreakdown, unwrapOrThrow } from "@/lib/money";
import { basisPointsToNumberForDisplay } from "@/lib/money/display";
import type { Money as CoreMoney } from "@/lib/money";
import { expenseBreakdown, monthlySeries, periodTotals } from "@/lib/ledger";
import type { LedgerRange } from "@/lib/ledger";
import type { Transaction } from "./types";
import {
  jalaliMonthRange,
  toLedgerRange,
  toLedgerTransaction,
  toLegacyMoney,
} from "@/features/shared/ledger-adapter";

export type PeriodRange = { startDate: string; endDate: string };
export type PeriodTotals = {
  income: Money;
  expense: Money;
  net: Money;
};

// Adapts legacy Jalali range filters to the exact ledger period calculator.
export function getPeriodTotals(
  transactions: readonly Transaction[],
  period: PeriodRange,
): PeriodTotals {
  const totals = unwrapOrThrow(
    periodTotals(transactions.map(toLedgerTransaction), toLedgerRange(period)),
  );
  const currencies = new Set([
    ...totals.income.map(({ currency }) => currency),
    ...totals.expense.map(({ currency }) => currency),
    ...totals.net.map(({ currency }) => currency),
  ]);
  if (currencies.size > 1) {
    throw new TypeError(
      "Legacy transaction selector cannot combine currencies.",
    );
  }
  const currency =
    totals.income[0]?.currency ?? totals.expense[0]?.currency ?? "IRT";
  const getAmount = (values: readonly CoreMoney[]) =>
    values.find((value) => value.currency === currency) ?? {
      amount: 0n,
      currency,
    };
  return {
    income: toLegacyMoney(getAmount(totals.income)),
    expense: toLegacyMoney(getAmount(totals.expense)),
    net: toLegacyMoney(getAmount(totals.net)),
  };
}

export type ExpenseCategoryTotal = {
  category: Category;
  amount: Money;
  percentage: number;
  percentageBasisPoints: bigint;
};

export type ExpenseBreakdown = {
  total: Money;
  items: ExpenseCategoryTotal[];
};

// Uses integer basis-point shares; the number percentage remains a display adapter.
export function getExpenseBreakdownByCategory(
  transactions: readonly Transaction[],
  categories: readonly Category[],
  period: PeriodRange,
): ExpenseBreakdown {
  const ledgerTransactions = transactions.map(toLedgerTransaction);
  const range = toLedgerRange(period);
  const ledgerItems = unwrapOrThrow(
    expenseBreakdown(ledgerTransactions, range),
  );
  const totals = unwrapOrThrow(periodTotals(ledgerTransactions, range));
  if (totals.expense.length > 1) {
    throw new TypeError("Legacy expense selector cannot combine currencies.");
  }
  const currency = totals.expense[0]?.currency ?? "IRT";
  const categoryById = new Map(
    categories.map((category) => [category.id, category]),
  );
  const relevantItems = ledgerItems.filter(
    (item) => item.amount.currency === currency,
  );
  const shares =
    relevantItems.length &&
    relevantItems.some((item) => item.amount.amount > 0n)
      ? unwrapOrThrow(percentBreakdown(relevantItems))
      : relevantItems.map((item) => ({ ...item, percentageBp: 0n }));
  const items = shares
    .map((item) => {
      const category =
        categoryById.get(item.categoryId) ??
        ({
          id: item.categoryId,
          name: "بدون دسته‌بندی",
          type: "expense",
          icon: "credit-card",
          colorToken: "--chart-6",
        } satisfies Category);
      return {
        category,
        amount: toLegacyMoney(item.amount),
        percentage: unwrapOrThrow(
          basisPointsToNumberForDisplay(item.percentageBp),
        ),
        percentageBasisPoints: item.percentageBp,
        amountExact: item.amount.amount,
      };
    })
    .sort((left, right) =>
      left.amountExact === right.amountExact
        ? 0
        : left.amountExact > right.amountExact
          ? -1
          : 1,
    )
    .map(({ category, amount, percentage, percentageBasisPoints }) => ({
      category,
      amount,
      percentage,
      percentageBasisPoints,
    }));
  return {
    total: totals.expense[0]
      ? toLegacyMoney(totals.expense[0])
      : { amount: 0, currency: "IRT" },
    items,
  };
}

export type MonthlyTrendPoint = {
  month: string;
  income: number;
  expense: number;
};

function totalInIrt(values: readonly CoreMoney[]) {
  if (values.some(({ currency }) => currency !== "IRT")) {
    throw new TypeError("Legacy monthly trend supports IRT only.");
  }
  return values.reduce((total, value) => total + value.amount, 0n);
}

// Produces the legacy monthly shape from Jalali-keyed bigint ledger series.
export function getMonthlyTrend(
  transactions: readonly Transaction[],
  monthKeys: readonly string[],
): MonthlyTrendPoint[] {
  if (monthKeys.length === 0) return [];
  const sortedKeys = [...monthKeys].sort();
  const firstMonth = sortedKeys[0];
  const lastMonth = sortedKeys.at(-1);
  if (!firstMonth || !lastMonth) return [];
  const from = jalaliMonthRange(firstMonth).from;
  const to = jalaliMonthRange(lastMonth).to;
  const series = unwrapOrThrow(
    monthlySeries(transactions.map(toLedgerTransaction), {
      from,
      to,
    } satisfies LedgerRange),
  );
  const byMonth = new Map(series.map((item) => [item.month, item]));
  return monthKeys.map((month) => {
    const point = byMonth.get(month);
    return {
      month,
      income: toLegacyMoney({
        amount: totalInIrt(point?.income ?? []),
        currency: "IRT",
      }).amount,
      expense: toLegacyMoney({
        amount: totalInIrt(point?.expense ?? []),
        currency: "IRT",
      }).amount,
    };
  });
}

// Builds an ordered Jalali month range and correctly crosses year boundaries.
export function getRecentJalaliMonthKeys(
  endMonth: string,
  count: number,
): string[] {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(endMonth);
  if (!match || !Number.isInteger(count) || count < 1) {
    throw new RangeError("Month and count must be valid.");
  }

  const endIndex = Number(match[1]) * 12 + Number(match[2]) - 1;
  return Array.from({ length: count }, (_, index) => {
    const monthIndex = endIndex - count + index + 1;
    const year = Math.floor(monthIndex / 12);
    const month = (monthIndex % 12) + 1;
    return `${year}-${String(month).padStart(2, "0")}`;
  });
}
