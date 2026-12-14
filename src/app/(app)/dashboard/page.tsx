import {
  formatJalaliDate,
  getJalaliDateKey,
  getJalaliMonthKey,
} from "@/lib/format/dates";
import { getTodayIsoDate } from "@/lib/format/jalali-date";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { getRepositories } from "@/features/shared/data-repositories";
import { getAccountOverview } from "@/features/accounts/selectors";
import {
  getPeriodTotals,
  getRecentJalaliMonthKeys,
  getMonthlyTrend,
  getExpenseBreakdownByCategory,
} from "@/features/transactions/selectors";
import { toLedgerRange } from "@/features/shared/ledger-adapter";
import type { PeriodTotals } from "@/features/transactions/selectors";
import { DashboardClient } from "@/features/dashboard/dashboard-client";

type RpcPeriodTotal = {
  currency_code: string;
  income_minor: string;
  expense_minor: string;
  net_minor: string;
};

function safeIrtNumber(value: string) {
  const amount = BigInt(value);
  if (
    amount > BigInt(Number.MAX_SAFE_INTEGER) ||
    amount < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new Error("مجموع تومانی از محدودهٔ نمایش امن این نسخه بیشتر است.");
  }
  return Number(amount);
}

function periodTotalsFromRpc(rows: unknown): PeriodTotals {
  if (!Array.isArray(rows)) throw new Error("پاسخ جمع دوره نامعتبر است.");
  const irt = (rows as RpcPeriodTotal[]).find(
    (row) => row.currency_code === "IRT",
  );
  return {
    income: {
      amount: irt ? safeIrtNumber(irt.income_minor) : 0,
      currency: "IRT",
    },
    expense: {
      amount: irt ? safeIrtNumber(irt.expense_minor) : 0,
      currency: "IRT",
    },
    net: { amount: irt ? safeIrtNumber(irt.net_minor) : 0, currency: "IRT" },
  };
}

export default async function DashboardPage() {
  const repositories = await getRepositories();
  const [{ appUser }, [accounts, allTransactions, categories]] =
    await Promise.all([
      getAuthenticatedContext(),
      Promise.all([
        repositories.accounts.list(),
        repositories.transactions.list(),
        repositories.categories.list(),
      ]),
    ]);
  const accountOverview = repositories.isMockData
    ? getAccountOverview(
        accounts.filter((account) => account.currency === "IRT"),
        allTransactions,
      )
    : null;
  const rpcBalances = await repositories.accounts.getBalances?.();
  const irtBalances = rpcBalances?.filter((row) => row.currency === "IRT");
  const totalIrtMinor = irtBalances?.reduce(
    (sum, row) => sum + BigInt(row.balanceMinor),
    0n,
  );
  if (totalIrtMinor === undefined && !accountOverview) {
    throw new Error("خواندن موجودی تومانی حساب‌ها انجام نشد.");
  }
  const totalBalance =
    totalIrtMinor === undefined
      ? accountOverview!.total
      : {
          amount: safeIrtNumber(totalIrtMinor.toString()),
          currency: "IRT" as const,
        };
  const now = new Date();
  const today = getTodayIsoDate(now);
  const todayJalali = getJalaliDateKey(today);
  const monthKey = getJalaliMonthKey(today);
  const period = { startDate: `${monthKey}-01`, endDate: todayJalali };
  const currentRange = toLedgerRange(period);
  const monthKeys = getRecentJalaliMonthKeys(monthKey, 12);
  const yearPeriod = {
    startDate: `${monthKeys[0]}-01`,
    endDate: todayJalali,
  };
  const yearRange = toLedgerRange(yearPeriod);
  // Chart selectors intentionally cap the RPC result before domain aggregation/rendering.
  const [monthlyRows, rpcTotals] = await Promise.all([
    repositories.transactions.list({
      fromDate: yearRange.from,
      toDate: yearRange.to,
    }),
    repositories.transactions.periodTotals?.(
      currentRange.from,
      currentRange.to,
    ),
  ]);
  const monthlyTransactions = monthlyRows.slice(0, 500);
  const recentTransactions = [...allTransactions].sort((left, right) =>
    right.date.localeCompare(left.date),
  );

  return (
    <DashboardClient
      userName={appUser?.name ?? "کاربر"}
      today={formatJalaliDate(now, "long")}
      totalBalance={totalBalance}
      monthTotals={
        rpcTotals
          ? periodTotalsFromRpc(rpcTotals)
          : getPeriodTotals(allTransactions, period)
      }
      trend={getMonthlyTrend(monthlyTransactions, monthKeys)}
      expenseBreakdown={getExpenseBreakdownByCategory(
        monthlyTransactions,
        categories,
        period,
      )}
      recentTransactions={recentTransactions.slice(0, 5)}
      categories={categories}
    />
  );
}
