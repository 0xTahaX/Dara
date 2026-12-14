import { describe, expect, it } from "vitest";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import {
  getAccountBalance,
  getTotalBalance,
} from "@/features/accounts/selectors";
import { MOCK_CATEGORIES } from "@/features/categories/mock-data";
import { getJalaliMonthKey } from "@/lib/format/dates";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import { getPeriodTotals } from "@/features/transactions/selectors";

describe("Phase 3 mock ledger consistency", () => {
  it("uses integer IRT amounts and links all records to mock accounts/categories", () => {
    const accountIds = new Set(MOCK_ACCOUNTS.map(({ id }) => id));
    const categoryIds = new Set(MOCK_CATEGORIES.map(({ id }) => id));

    expect(MOCK_TRANSACTIONS).toHaveLength(113);
    expect(
      new Set(MOCK_TRANSACTIONS.map(({ date }) => getJalaliMonthKey(date))),
    ).toEqual(
      new Set([
        "1404-10",
        "1404-11",
        "1404-12",
        "1405-01",
        "1405-02",
        "1405-03",
        "1405-04",
        "1405-05",
        "1405-06",
        "1405-07",
        "1405-08",
        "1405-09",
      ]),
    );

    for (const transaction of MOCK_TRANSACTIONS) {
      expect(Number.isSafeInteger(transaction.amount.amount)).toBe(true);
      expect(transaction.amount.currency).toBe("IRT");
      if (transaction.type === "transfer") {
        expect(accountIds.has(transaction.fromAccountId)).toBe(true);
        expect(accountIds.has(transaction.toAccountId)).toBe(true);
      } else {
        expect(accountIds.has(transaction.accountId)).toBe(true);
        if (transaction.categoryId)
          expect(categoryIds.has(transaction.categoryId)).toBe(true);
      }
    }
  });

  it("keeps monthly income, expense, and account balances internally consistent", () => {
    const currentMonth = getPeriodTotals(MOCK_TRANSACTIONS, {
      startDate: "1405-09-01",
      endDate: "1405-09-30",
    });
    const totalBalance = getTotalBalance(MOCK_ACCOUNTS, MOCK_TRANSACTIONS);
    const accountBalances = MOCK_ACCOUNTS.map((account) =>
      getAccountBalance(account, MOCK_TRANSACTIONS),
    );

    expect(currentMonth.income.amount).toBe(51_500_000);
    expect(currentMonth.expense.amount).toBe(19_650_000);
    expect(accountBalances.every(({ amount }) => amount >= 0)).toBe(true);
    expect(totalBalance.amount).toBe(112_700_000);
    expect(
      accountBalances.reduce((sum, balance) => sum + balance.amount, 0),
    ).toBe(totalBalance.amount);
  });
});
