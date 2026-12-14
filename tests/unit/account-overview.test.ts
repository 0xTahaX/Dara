import { describe, expect, it } from "vitest";
import { accountsRepository } from "@/features/accounts/repository";
import {
  getAccountOverview,
  getTotalBalance,
  groupBalancesByCurrency,
} from "@/features/accounts/selectors";
import { transactionsRepository } from "@/features/transactions/repository";

describe("mock account overview", () => {
  it("reconciles account-page totals and shares the dashboard total source", async () => {
    const [accounts, transactions] = await Promise.all([
      accountsRepository.list(),
      transactionsRepository.list(),
    ]);
    const overview = getAccountOverview(accounts, transactions);
    const sumOfAccountBalances = overview.balances.reduce(
      (sum, item) => sum + item.balance.amount,
      0,
    );

    expect(overview.total).toEqual({
      amount: sumOfAccountBalances,
      currency: "IRT",
    });
    expect(overview.total).toEqual(getTotalBalance(accounts, transactions));
    expect(
      overview.cash.amount + overview.wallets.amount + overview.banks.amount,
    ).toBe(overview.total.amount);
  });
});

describe("currency-aware account summaries", () => {
  it("aggregates by account type without adding different currencies", () => {
    const rows = [
      {
        account: { type: "cash" },
        balance: { amount: 10_000, currency: "IRT" as const },
      },
      {
        account: { type: "bank" },
        balance: { amount: 20, currency: "USD" as const },
      },
      {
        account: { type: "cash" },
        balance: { amount: 5, currency: "USD" as const },
      },
    ];
    expect(groupBalancesByCurrency(rows)).toEqual(
      [
        { amount: 25, currency: "USD" },
        { amount: 10_000, currency: "IRT" },
      ].sort((a, b) => a.currency.localeCompare(b.currency)),
    );
    expect(groupBalancesByCurrency(rows, "cash")).toEqual(
      [
        { amount: 5, currency: "USD" },
        { amount: 10_000, currency: "IRT" },
      ].sort((a, b) => a.currency.localeCompare(b.currency)),
    );
  });
});
