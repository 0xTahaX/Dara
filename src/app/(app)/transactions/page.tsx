import { getRecentJalaliMonthKeys } from "@/features/transactions/selectors";
import { getJalaliDateKey, getJalaliMonthKey } from "@/lib/format/dates";
import { getTodayIsoDate } from "@/lib/format/jalali-date";
import { toLedgerRange } from "@/features/shared/ledger-adapter";
import { getRepositories } from "@/features/shared/data-repositories";
import { parseTransactionFilterQuery } from "@/features/transactions/filter-query";
import { TransactionsPageClient } from "@/features/transactions/transactions-page-client";

export default async function TransactionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = parseTransactionFilterQuery(await searchParams);
  const repositories = await getRepositories();
  const today = getTodayIsoDate(new Date());
  const todayJalali = getJalaliDateKey(today);
  const monthKeys = getRecentJalaliMonthKeys(getJalaliMonthKey(today), 3);
  const period = {
    startDate: `${monthKeys[0]}-01`,
    endDate: todayJalali,
  };
  const ledgerRange = toLedgerRange(period);
  const [page, accounts, categories, aggregateTransactions] = await Promise.all(
    [
      repositories.transactions.page?.({
        fromDate: query.from,
        toDate: query.to,
        type: query.type,
        categoryId: query.category,
        accountId: query.account,
        query: query.q,
        page: query.page,
      }),
      repositories.accounts.list(),
      repositories.categories.list(),
      repositories.transactions.list({
        fromDate: ledgerRange.from,
        toDate: ledgerRange.to,
      }),
    ],
  );

  return (
    <TransactionsPageClient
      transactions={page?.items ?? []}
      aggregateTransactions={aggregateTransactions}
      pageInfo={{
        page: page?.page ?? 1,
        pageSize: page?.pageSize ?? 25,
        total: page?.total ?? 0,
      }}
      initialFilters={{
        dateRange: { from: query.from, to: query.to },
        type: query.type ?? "all",
        categoryId: query.category ?? "all",
        accountId: query.account ?? "all",
        query: query.q ?? "",
      }}
      isMockData={repositories.isMockData}
      accounts={accounts}
      categories={categories}
      period={period}
    />
  );
}
