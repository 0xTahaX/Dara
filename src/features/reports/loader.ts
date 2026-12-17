import "server-only";
import { z } from "zod";
import type { Category } from "@/features/categories/types";
import type { Account } from "@/features/accounts/types";
import type { Goal } from "@/features/goals/types";
import { getRepositories } from "@/features/shared/data-repositories";
import type {
  LedgerRange,
  LedgerTransaction,
  MonthlyPoint,
} from "@/lib/ledger";
import { isIsoDate } from "@/lib/format/jalali-date";
import {
  expenseBreakdown,
  monthlySeries,
  periodTotals,
  savingsRateBp,
} from "@/lib/ledger";
import { unwrapOrThrow } from "@/lib/money";
import { getReportPeriodBounds } from "./report-period";
import { getGoalMonthWindow } from "@/features/goals/date-window";
import type { ReportPeriod } from "./report-period";
import type { ReportPeriodTotalsRow } from "./repository";

export const REPORT_TRANSACTION_CAP = 5_000;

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
const ledgerTransactionSchema = z.discriminatedUnion("type", [
  z.object({
    id: z.string().min(1),
    status: z.enum(["active", "void"]),
    date: z.string().refine(isIsoDate),
    amount: z.object({ amount: z.bigint(), currency: z.literal("IRT") }),
    description: z.string(),
    voidedAt: z.string().optional(),
    type: z.enum(["income", "expense"]),
    accountId: z.string().min(1),
    categoryId: z.string().min(1).optional(),
  }),
  z.object({
    id: z.string().min(1),
    status: z.enum(["active", "void"]),
    date: z.string().refine(isIsoDate),
    amount: z.object({ amount: z.bigint(), currency: z.literal("IRT") }),
    description: z.string(),
    voidedAt: z.string().optional(),
    type: z.literal("transfer"),
    fromAccountId: z.string().min(1),
    toAccountId: z.string().min(1),
  }),
]);
const reportTransactionBatchSchema = z
  .object({
    rows: z.array(ledgerTransactionSchema),
    rowsFetched: z.number().int().nonnegative(),
    hasNonIrtTransactions: z.boolean(),
    hasActiveIrtTransactions: z.boolean(),
  })
  .refine((batch) => batch.rowsFetched >= batch.rows.length);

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
  transactionCapHit: boolean;
  goals: Goal[];
};

function amountForCurrency(
  values: readonly { amount: bigint; currency: string }[],
  currency = "IRT",
) {
  return values.find((value) => value.currency === currency)?.amount ?? 0n;
}

function bestMonth(points: readonly MonthlyPoint[]) {
  if (
    points.every(
      (point) =>
        amountForCurrency(point.income) === 0n &&
        amountForCurrency(point.expense) === 0n,
    )
  )
    return null;
  let best: MonthlyPoint | undefined;
  let bestNet = 0n;
  for (const point of points) {
    const net = amountForCurrency(point.net);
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

// Loads the IRT report through owner-scoped repositories and serializes exact integer text.
export async function loadReportsPage(
  period: ReportPeriod,
  today: string,
): Promise<ReportPageData> {
  const bounds = getReportPeriodBounds(period, today);
  const goalMonth = getGoalMonthWindow(today);
  const repositories = await getRepositories();
  const [rawTotals, rawBalances, accounts, categories, goals] =
    await Promise.all([
      repositories.reports.periodTotals(bounds.from, bounds.to),
      repositories.reports.accountBalances(),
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

  const transactionIds = new Set<string>();
  const transactions: LedgerTransaction[] = [];
  let rowsFetched = 0;
  let transactionCapHit = false;
  let hasActiveIrtTransactions = false;
  let hasOtherCurrencies =
    totals.some((row) => row.currency_code !== "IRT") ||
    balances.some((row) => row.currency_code !== "IRT");

  // Fetch newest Jalali months first so a capped report keeps the most recent rows.
  for (const month of [...bounds.months].reverse()) {
    const batch = reportTransactionBatchSchema.parse(
      await repositories.reports.transactions(month.from, month.to),
    );
    hasOtherCurrencies ||= batch.hasNonIrtTransactions;
    hasActiveIrtTransactions ||= batch.hasActiveIrtTransactions;
    const remaining = Math.max(REPORT_TRANSACTION_CAP - rowsFetched, 0);
    const rowsToKeep = batch.rows.slice(0, remaining);
    for (const transaction of rowsToKeep) {
      if (transactionIds.has(transaction.id))
        throw new Error("پاسخ تراکنش‌ها شامل شناسهٔ تکراری است.");
      transactionIds.add(transaction.id);
      transactions.push(transaction);
    }
    if (batch.rowsFetched > remaining) {
      rowsFetched = REPORT_TRANSACTION_CAP;
      transactionCapHit = true;
      break;
    }
    rowsFetched += batch.rowsFetched;
  }

  const range: LedgerRange = { from: bounds.from, to: bounds.to };
  const totalsFromTransactions = unwrapOrThrow(
    // Shared ledger logic is also used by the transactions summary and dashboard.
    periodTotals(transactions, range),
  );
  const points = unwrapOrThrow(monthlySeries(transactions, range));
  const expenses = unwrapOrThrow(expenseBreakdown(transactions, range)).filter(
    (row) => row.amount.currency === "IRT",
  );
  const rpcIrt = totalsByCurrency.get("IRT");
  const incomeMinor = rpcIrt?.income_minor ?? "0";
  const expenseMinor = rpcIrt?.expense_minor ?? "0";
  const netMinor = rpcIrt?.net_minor ?? "0";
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
    .reduce((sum, row) => sum + BigInt(row.balanceMinor), 0n)
    .toString();
  const byMonth = new Map(points.map((point) => [point.month, point]));
  const trend = bounds.months.map(({ month }) => {
    const point = byMonth.get(month);
    return {
      month,
      incomeMinor: amountForCurrency(point?.income ?? []).toString(),
      expenseMinor: amountForCurrency(point?.expense ?? []).toString(),
    };
  });
  // Period totals are authoritative RPC aggregates; this guards small uncapped reads.
  if (!transactionCapHit) {
    const selectedIncome = amountForCurrency(totalsFromTransactions.income);
    const selectedExpense = amountForCurrency(totalsFromTransactions.expense);
    if (
      selectedIncome.toString() !== incomeMinor ||
      selectedExpense.toString() !== expenseMinor
    )
      throw new Error("جمع دفتر تراکنش با جمع گزارش هماهنگ نیست.");
  }

  return {
    period,
    from: bounds.from,
    to: bounds.to,
    totals: { incomeMinor, expenseMinor, netMinor },
    savingsRateBp: rate?.toString() ?? null,
    trend,
    breakdown: expenses.map((item) => {
      const category = findCategory(categories, item.categoryId);
      return {
        categoryId: item.categoryId,
        name: category.name,
        colorToken: category.colorToken,
        amountMinor: item.amount.amount.toString(),
        percentageBp: item.percentageBp.toString(),
      };
    }),
    netBalanceMinor,
    accountBalances,
    bestMonth: bestMonth(points),
    hasTransactions: hasActiveIrtTransactions,
    hasOtherCurrencies,
    transactionCapHit,
    goals,
  };
}
