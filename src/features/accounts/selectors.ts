import type { Money } from "@/features/shared/types";
import {
  toLedgerAccount,
  toLedgerTransaction,
  toLegacyMoney,
} from "@/features/shared/ledger-adapter";
import { unwrapOrThrow } from "@/lib/money";
import { accountBalance, totalBalancesByCurrency } from "@/lib/ledger";
import type { Transaction } from "@/features/transactions/types";
import type { Account, AccountType } from "./types";

// Adapts legacy IRT models to the pure bigint ledger balance calculation.
export function getAccountBalance(
  account: Account,
  transactions: readonly Transaction[],
): Money {
  const result = accountBalance(
    toLedgerAccount(account),
    transactions.map(toLedgerTransaction),
  );
  return toLegacyMoney(unwrapOrThrow(result));
}

// Preserves the single-currency UI contract; multi-currency totals stay separate in the core.
export function getTotalBalance(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
): Money {
  const result = unwrapOrThrow(
    totalBalancesByCurrency(
      accounts.map(toLedgerAccount),
      transactions.map(toLedgerTransaction),
    ),
  );
  if (result.length > 1) {
    throw new TypeError("Cannot total account balances across currencies.");
  }
  return result[0] ? toLegacyMoney(result[0]) : { amount: 0, currency: "IRT" };
}

export type AccountOverview = {
  balances: Array<{ account: Account; balance: Money }>;
  total: Money;
  cash: Money;
  wallets: Money;
  banks: Money;
};

// Derives per-account and account-type totals from the shared ledger engine.
export function getAccountOverview(
  accounts: readonly Account[],
  transactions: readonly Transaction[],
): AccountOverview {
  const totalByType = (type: AccountType) =>
    getTotalBalance(
      accounts.filter((account) => account.type === type),
      transactions,
    );

  return {
    balances: accounts.map((account) => ({
      account,
      balance: getAccountBalance(account, transactions),
    })),
    total: getTotalBalance(accounts, transactions),
    cash: totalByType("cash"),
    wallets: totalByType("wallet"),
    banks: totalByType("bank"),
  };
}

// Keeps account balance summaries currency-separated with exact bigint addition.
export function groupBalancesByCurrency(
  rows: ReadonlyArray<{ account: { type: string }; balance: Money }>,
  type?: AccountType,
): Money[] {
  const totals = new Map<string, bigint>();
  for (const row of rows) {
    if (type && row.account.type !== type) continue;
    totals.set(
      row.balance.currency,
      (totals.get(row.balance.currency) ?? 0n) + BigInt(row.balance.amount),
    );
  }
  return [...totals]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, amount]) => {
      if (
        amount > BigInt(Number.MAX_SAFE_INTEGER) ||
        amount < BigInt(Number.MIN_SAFE_INTEGER)
      ) {
        throw new RangeError("Account total exceeds safe display range.");
      }
      return {
        amount: Number(amount),
        currency: currency as Money["currency"],
      };
    });
}
