import { formatJalaliDate } from "@/lib/format/dates";
import { getDashboardPeriods } from "@/features/dashboard/period";
import { getTodayIso } from "@/lib/format/today";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { getRepositories } from "@/features/shared/data-repositories";
import { getAccountOverview } from "@/features/accounts/selectors";
import {
  toLedgerRange,
  jalaliMonthRange,
} from "@/features/shared/ledger-adapter";
import type {
  PeriodTotals,
  ExpenseBreakdown,
  MonthlyTrendPoint,
} from "@/features/transactions/selectors";
import type { Category } from "@/features/categories/types";
import { DashboardClient } from "@/features/dashboard/dashboard-client";
import { getGoalMonthWindow } from "@/features/goals/date-window";
import { getOverallGoalProgress } from "@/features/goals/selectors";
import {
  basisPointsToNumberForDisplay,
  percentBreakdown,
  unwrapOrThrow,
} from "@/lib/money";

function safeIrtNumber(value: string): number {
  const amount = BigInt(value);
  if (
    amount > BigInt(Number.MAX_SAFE_INTEGER) ||
    amount < BigInt(Number.MIN_SAFE_INTEGER)
  )
    throw new Error("مجموع تومانی از محدودهٔ نمایش امن این نسخه بیشتر است.");
  return Number(amount);
}

function expenseBreakdownFromRows(
  rows: Awaited<
    ReturnType<
      Awaited<ReturnType<typeof getRepositories>>["reports"]["categoryTotals"]
    >
  >,
  categories: Category[],
): ExpenseBreakdown {
  const normalized = rows.map((row) => {
    const id = row.category_id ?? "uncategorized";
    const category = categories.find((item) => item.id === id) ?? {
      id,
      name: row.category_name ?? "بدون دسته‌بندی",
      type: "expense" as const,
      icon: "credit-card" as const,
      colorToken: row.color_token ?? ("--chart-6" as const),
    };
    return {
      category,
      amount: { amount: BigInt(row.expense_minor), currency: "IRT" as const },
    };
  });
  const shares = normalized.length
    ? unwrapOrThrow(percentBreakdown(normalized))
    : [];
  const total = normalized.reduce((sum, item) => sum + item.amount.amount, 0n);
  return {
    total: { amount: safeIrtNumber(total.toString()), currency: "IRT" },
    items: shares.map((item) => ({
      category: item.category,
      amount: {
        amount: safeIrtNumber(item.amount.amount.toString()),
        currency: "IRT",
      },
      percentage: unwrapOrThrow(
        basisPointsToNumberForDisplay(item.percentageBp),
      ),
      percentageBasisPoints: item.percentageBp,
    })),
  };
}

export default async function DashboardPage() {
  const repositories = await getRepositories();
  const today = getTodayIso();
  const goalMonth = getGoalMonthWindow(today);
  const { currentMonth: period, monthKeys } = getDashboardPeriods(today);
  const currentRange = toLedgerRange(period);
  const currentMonthKey = monthKeys.at(-1);
  if (!currentMonthKey) throw new Error("ماه جاری پیدا نشد.");
  const ranges = monthKeys.map((month) => {
    const range = jalaliMonthRange(month);
    return {
      month,
      from: range.from,
      to: month === currentMonthKey ? today : range.to,
    };
  });
  const [
    { appUser },
    [accounts, transactionRows, categories],
    goalRows,
    reminders,
    rpcBalances,
    [monthlyRows, categoryRows],
  ] = await Promise.all([
    getAuthenticatedContext(),
    Promise.all([
      repositories.accounts.list(),
      repositories.isMockData
        ? repositories.transactions.list()
        : repositories.transactions.recent(),
      repositories.categories.list(),
    ]),
    repositories.goals.list({
      today,
      monthStart: goalMonth.from,
      monthEnd: goalMonth.to,
    }),
    repositories.notes.listNotifications(true),
    repositories.accounts.getBalances?.() ?? Promise.resolve(undefined),
    Promise.all([
      repositories.reports.monthlyTotals(ranges),
      repositories.reports.categoryTotals(currentRange.from, currentRange.to),
    ]),
  ]);
  const allTransactions = repositories.isMockData ? transactionRows : [];
  const goals = goalRows.filter((goal) => !goal.archived);
  const goalSummary = getOverallGoalProgress(goals);
  const accountOverview = repositories.isMockData
    ? getAccountOverview(
        accounts.filter((account) => account.currency === "IRT"),
        allTransactions,
      )
    : null;
  const irtBalances = rpcBalances?.filter((row) => row.currency === "IRT");
  const totalIrtMinor = irtBalances?.reduce(
    (sum, row) => sum + BigInt(row.balanceMinor),
    0n,
  );
  if (totalIrtMinor === undefined && !accountOverview)
    throw new Error("خواندن موجودی تومانی حساب‌ها انجام نشد.");
  const totalBalance =
    totalIrtMinor === undefined
      ? accountOverview!.total
      : {
          amount: safeIrtNumber(totalIrtMinor.toString()),
          currency: "IRT" as const,
        };

  if (
    monthlyRows.length !== monthKeys.length ||
    monthlyRows.some((row, index) => row.month !== monthKeys[index])
  )
    throw new Error("روند ماهانهٔ داشبورد ناقص یا نامرتب است.");
  const monthlyIncome = monthlyRows.map(
    (row) =>
      ({
        month: row.month,
        income: safeIrtNumber(row.income_minor),
        expense: safeIrtNumber(row.expense_minor),
      }) satisfies MonthlyTrendPoint,
  );
  const currentMonth = monthlyRows.find((row) => row.month === currentMonthKey);
  const monthTotals: PeriodTotals = currentMonth
    ? {
        income: {
          amount: safeIrtNumber(currentMonth.income_minor),
          currency: "IRT",
        },
        expense: {
          amount: safeIrtNumber(currentMonth.expense_minor),
          currency: "IRT",
        },
        net: { amount: safeIrtNumber(currentMonth.net_minor), currency: "IRT" },
      }
    : {
        income: { amount: 0, currency: "IRT" },
        expense: { amount: 0, currency: "IRT" },
        net: { amount: 0, currency: "IRT" },
      };
  const expenseBreakdown = expenseBreakdownFromRows(categoryRows, categories);
  if (
    BigInt(expenseBreakdown.total.amount) !== BigInt(monthTotals.expense.amount)
  )
    throw new Error("جمع هزینه‌های نمودار با جمع ماهانه هماهنگ نیست.");
  const recentTransactions = [...transactionRows]
    .sort((left, right) => right.date.localeCompare(left.date))
    .slice(0, 5);

  return (
    <DashboardClient
      userName={appUser?.name ?? "کاربر"}
      today={formatJalaliDate(today, "long")}
      totalBalance={totalBalance}
      reminders={reminders}
      setupProgress={{
        hasAccount: accounts.length > 0,
        hasTransaction: transactionRows.length > 0,
        hasGoal: goals.length > 0,
      }}
      monthTotals={monthTotals}
      trend={monthlyIncome}
      expenseBreakdown={expenseBreakdown}
      recentTransactions={recentTransactions}
      categories={categories}
      goals={goals}
      goalSavings={{ amount: goalSummary.saved.amount, currency: "IRT" }}
    />
  );
}
