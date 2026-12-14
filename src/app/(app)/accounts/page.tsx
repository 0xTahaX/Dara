import {
  getAccountOverview,
  groupBalancesByCurrency,
} from "@/features/accounts/selectors";
import { getRepositories } from "@/features/shared/data-repositories";
import type { Money } from "@/features/shared/types";
import { AccountsPageClient } from "@/features/accounts/accounts-page-client";
import { getJalaliDateKey } from "@/lib/format/dates";

function safeAmount(text: string) {
  const amount = BigInt(text);
  if (
    amount > BigInt(Number.MAX_SAFE_INTEGER) ||
    amount < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    throw new Error("موجودی از محدودهٔ نمایش امن این نسخه بیشتر است.");
  }
  return Number(amount);
}

export default async function AccountsPage() {
  const repositories = await getRepositories();
  const [accounts, transactions, rpcBalances] = await Promise.all([
    repositories.accounts.list(),
    repositories.transactions.list(),
    repositories.accounts.getBalances?.(),
  ]);
  const overview = repositories.isMockData
    ? getAccountOverview(accounts, transactions)
    : null;
  const balances = new Map(
    (rpcBalances ?? []).map((row) => [row.accountId, row]),
  );
  const balanceRows = accounts.map((account) => {
    const record = balances.get(account.id);
    const mockBalance = overview?.balances.find(
      (row) => row.account.id === account.id,
    )?.balance;
    if (!record && !mockBalance) throw new Error("پاسخ موجودی حساب پیدا نشد.");
    if (record && record.currency !== account.openingBalance.currency) {
      throw new Error("ارز حساب با ارز موجودی آن هم‌خوانی ندارد.");
    }
    return {
      account,
      balance: record
        ? {
            amount: safeAmount(record.balanceMinor),
            currency: record.currency as Money["currency"],
          }
        : mockBalance!,
    };
  });
  const recentMovements = [...transactions]
    .sort((left, right) =>
      getJalaliDateKey(right.date).localeCompare(getJalaliDateKey(left.date)),
    )
    .slice(0, 6);

  return (
    <AccountsPageClient
      accounts={balanceRows}
      transactions={transactions}
      recentMovements={recentMovements}
      isMockData={repositories.isMockData}
      summary={{
        total: groupBalancesByCurrency(balanceRows),
        cash: groupBalancesByCurrency(balanceRows, "cash"),
        wallets: groupBalancesByCurrency(balanceRows, "wallet"),
        banks: groupBalancesByCurrency(balanceRows, "bank"),
      }}
    />
  );
}
