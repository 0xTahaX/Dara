import "server-only";
import { z } from "zod";
import type { Category } from "@/features/categories/types";
import type { Account } from "@/features/accounts/types";
import type { Goal } from "@/features/goals/types";
import { getRepositories } from "@/features/shared/data-repositories";
import { savingsRateBp } from "@/lib/ledger";
import { percentBreakdown, unwrapOrThrow } from "@/lib/money";
import { getReportPeriodBounds } from "./report-period";
import { getGoalMonthWindow } from "@/features/goals/date-window";
import type { ReportPeriod } from "./report-period";
import type {
  ReportCategoryTotalsRow,
  ReportMonthlyTotalsRow,
  ReportPeriodTotalsRow,
} from "./repository";

const currencySchema = z.enum([
  "IRT",
  "USD",
  "EUR",
  "AED",
  "USDT",
  "BTC",
  "ETH",
]);
const signedIntegerText = z.string().regex(/^(0|-?[1-9][0-9]*)$/);
const reportTotalsSchema = z.array(
  z.object({
    currency_code: currencySchema,
    income_minor: z.string().regex(/^(0|[1-9][0-9]*)$/),
    expense_minor: z.string().regex(/^(0|[1-9][0-9]*)$/),
    net_minor: signedIntegerText,
  }),
);
const reportBalancesSchema = z.array(
  z.object({
    account_id: z.string().min(1),
    currency_code: currencySchema,
    balance_minor: signedIntegerText,
  }),
);
export type ReportPageData = {
  period: ReportPeriod;
  from: string;
  to: string;
  totals: { incomeMinor: string; expenseMinor: string; netMinor: string };
  savingsRateBp: string | null;
  trend: Array<{ month: string; incomeMinor: string; expenseMinor: string }>;
  breakdown: Array<{
    categoryId: string;
    name: string;
    colorToken: Category["colorToken"];
    amountMinor: string;
    percentageBp: string;
  }>;
  netBalanceMinor: string;
  accountBalances: Array<{
    accountId: string;
    name: string;
    balanceMinor: string;
  }>;
  bestMonth: { month: string; netMinor: string } | null;
  hasTransactions: boolean;
  hasOtherCurrencies: boolean;
  goals: Goal[];
};

function bestMonth(points: readonly ReportMonthlyTotalsRow[]) {
  if (
    points.every(
      (point) =>
        BigInt(point.income_minor) === 0n && BigInt(point.expense_minor) === 0n,
    )
  )
    return null;
  let best: ReportMonthlyTotalsRow | undefined;
  let bestNet = 0n;
  for (const point of points) {
    const net = BigInt(point.net_minor);
    if (!best || net > bestNet) {
      best = point;
      bestNet = net;
    }
  }
  return best ? { month: best.month, netMinor: bestNet.toString() } : null;
}

function findCategory(
  categories: readonly Category[],
  categoryId: string,
): Category {
  return (
    categories.find((category) => category.id === categoryId) ?? {
      id: categoryId,
      name: "بدون دسته‌بندی",
      type: "expense",
      icon: "credit-card",
      colorToken: "--chart-6",
    }
  );
}

function mapCategoryBreakdown(
  rows: readonly ReportCategoryTotalsRow[],
  categories: readonly Category[],
) {
  const prepared = rows.map((row) => {
    const categoryId = row.category_id ?? "uncategorized";
    const category = findCategory(categories, categoryId);
    return {
      categoryId,
      category,
      amount: { amount: BigInt(row.expense_minor), currency: "IRT" as const },
    };
  });
  const shares = prepared.length
    ? unwrapOrThrow(percentBreakdown(prepared))
    : [];
  return shares.map((row) => ({
    categoryId: row.categoryId,
    name: row.category.name,
    colorToken: row.category.colorToken,
    amountMinor: row.amount.amount.toString(),
    percentageBp: row.percentageBp.toString(),
  }));
}

// Loads the IRT report through owner-scoped repositories and serializes exact integer text.
export async function loadReportsPage(
  period: ReportPeriod,
  today: string,
): Promise<ReportPageData> {
  const bounds = getReportPeriodBounds(period, today);
  const goalMonth = getGoalMonthWindow(today);
  const repositories = await getRepositories();
  const [
    rawTotals,
    rawBalances,
    monthlyRows,
    categoryRows,
    activity,
    accounts,
    categories,
    goals,
  ] = await Promise.all([
    repositories.reports.periodTotals(bounds.from, bounds.to),
    repositories.reports.accountBalances(),
    repositories.reports.monthlyTotals(bounds.months),
    repositories.reports.categoryTotals(bounds.from, bounds.to),
    repositories.reports.activityFlags(bounds.from, bounds.to),
    repositories.accounts.list(),
    repositories.categories.list(),
    repositories.goals.list({
      today,
      monthStart: goalMonth.from,
      monthEnd: goalMonth.to,
    }),
  ]);
  const totals = reportTotalsSchema.parse(rawTotals);
  const balances = reportBalancesSchema.parse(rawBalances);
  const totalsByCurrency = new Map<string, ReportPeriodTotalsRow>();
  for (const row of totals) {
    if (totalsByCurrency.has(row.currency_code))
      throw new Error("پاسخ جمع دوره شامل ارز تکراری است.");
    if (
      BigInt(row.income_minor) - BigInt(row.expense_minor) !==
      BigInt(row.net_minor)
    )
      throw new Error("پاسخ جمع دوره سازگار نیست.");
    totalsByCurrency.set(row.currency_code, row);
  }

  if (
    monthlyRows.length !== bounds.months.length ||
    monthlyRows.some((row, index) => {
      const expected = bounds.months[index];
      return (
        !expected ||
        row.month !== expected.month ||
        row.from !== expected.from ||
        row.to !== expected.to ||
        BigInt(row.income_minor) - BigInt(row.expense_minor) !==
          BigInt(row.net_minor)
      );
    })
  )
    throw new Error("پاسخ روند ماهانه با مرز ماه‌های درخواستی سازگار نیست.");

  const rpcIrt = totalsByCurrency.get("IRT");
  const incomeMinor = rpcIrt?.income_minor ?? "0";
  const expenseMinor = rpcIrt?.expense_minor ?? "0";
  const netMinor = rpcIrt?.net_minor ?? "0";
  const monthIncome = monthlyRows.reduce(
    (sum, row) => sum + BigInt(row.income_minor),
    0n,
  );
  const monthExpense = monthlyRows.reduce(
    (sum, row) => sum + BigInt(row.expense_minor),
    0n,
  );
  if (
    monthIncome.toString() !== incomeMinor ||
    monthExpense.toString() !== expenseMinor
  )
    throw new Error("جمع ماهانه با جمع کامل دوره هماهنگ نیست.");

  const breakdown = mapCategoryBreakdown(categoryRows, categories);
  const categorizedExpense = breakdown.reduce(
    (sum, item) => sum + BigInt(item.amountMinor),
    0n,
  );
  if (categorizedExpense.toString() !== expenseMinor)
    throw new Error("جمع دسته‌بندی‌ها با جمع کامل هزینه‌ها هماهنگ نیست.");

  const rate = unwrapOrThrow(
    savingsRateBp(
      { amount: BigInt(incomeMinor), currency: "IRT" },
      { amount: BigInt(expenseMinor), currency: "IRT" },
    ),
  );
  const accountsById = new Map(
    accounts.map((account) => [account.id, account]),
  );
  const accountBalances = balances
    .filter((row) => row.currency_code === "IRT")
    .map((row) => {
      const account: Account | undefined = accountsById.get(row.account_id);
      if (!account) throw new Error("حساب موجودی در پاسخ حساب‌ها پیدا نشد.");
      return {
        accountId: row.account_id,
        name: account.name,
        balanceMinor: row.balance_minor,
      };
    });
  const netBalanceMinor = accountBalances
    .reduce((sum, account) => sum + BigInt(account.balanceMinor), 0n)
    .toString();
  const trend = monthlyRows.map((row) => ({
    month: row.month,
    incomeMinor: row.income_minor,
    expenseMinor: row.expense_minor,
  }));

  return {
    period,
    from: bounds.from,
    to: bounds.to,
    totals: { incomeMinor, expenseMinor, netMinor },
    savingsRateBp: rate?.toString() ?? null,
    trend,
    breakdown,
    netBalanceMinor,
    accountBalances,
    bestMonth: bestMonth(monthlyRows),
    hasTransactions: activity.has_active_irt_transactions,
    hasOtherCurrencies:
      activity.has_non_irt_transactions ||
      totals.some((row) => row.currency_code !== "IRT") ||
      balances.some((row) => row.currency_code !== "IRT"),
    goals,
  };
}
