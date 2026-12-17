import "server-only";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import { getAccountBalance } from "@/features/accounts/selectors";
import { MOCK_CATEGORIES } from "@/features/categories/mock-data";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import { toLedgerTransaction } from "@/features/shared/ledger-adapter";
import { periodTotals } from "@/lib/ledger";
import { unwrapOrThrow } from "@/lib/money";
import type { ReportMonthRange, ReportsRepository } from "./repository";

// Keeps CI's auth bypass deterministic while exercising the same aggregate contract.
export class MockReportsRepository implements ReportsRepository {
  async periodTotals(from: string, to: string) {
    const totals = unwrapOrThrow(
      periodTotals(MOCK_TRANSACTIONS.map(toLedgerTransaction), { from, to }),
    );
    const currencies = new Set([
      ...totals.income.map((row) => row.currency),
      ...totals.expense.map((row) => row.currency),
      ...totals.net.map((row) => row.currency),
    ]);
    return [...currencies].map((currency_code) => ({
      currency_code,
      income_minor:
        totals.income
          .find((row) => row.currency === currency_code)
          ?.amount.toString() ?? "0",
      expense_minor:
        totals.expense
          .find((row) => row.currency === currency_code)
          ?.amount.toString() ?? "0",
      net_minor:
        totals.net
          .find((row) => row.currency === currency_code)
          ?.amount.toString() ?? "0",
    }));
  }

  async accountBalances() {
    return MOCK_ACCOUNTS.map((account) => ({
      account_id: account.id,
      currency_code: account.currency,
      balance_minor: String(
        getAccountBalance(account, MOCK_TRANSACTIONS).amount,
      ),
    }));
  }

  async monthlyTotals(ranges: ReportMonthRange[]) {
    return ranges.map((range: ReportMonthRange) => {
      const totals = unwrapOrThrow(
        periodTotals(MOCK_TRANSACTIONS.map(toLedgerTransaction), {
          from: range.from,
          to: range.to,
        }),
      );
      const amount = (rows: typeof totals.income) =>
        rows.find((row) => row.currency === "IRT")?.amount.toString() ?? "0";
      const income_minor = amount(totals.income);
      const expense_minor = amount(totals.expense);
      return {
        ...range,
        income_minor,
        expense_minor,
        net_minor: (BigInt(income_minor) - BigInt(expense_minor)).toString(),
      };
    });
  }

  async categoryTotals(from: string, to: string) {
    const groups = new Map<
      string,
      { categoryId: string | null; amount: bigint }
    >();
    for (const transaction of MOCK_TRANSACTIONS) {
      const day = transaction.date.slice(0, 10);
      if (
        transaction.type !== "expense" ||
        transaction.status !== "active" ||
        transaction.amount.currency !== "IRT" ||
        day < from ||
        day > to
      )
        continue;
      const categoryId = transaction.categoryId ?? null;
      const key = categoryId ?? "__uncategorized__";
      const group = groups.get(key) ?? { categoryId, amount: 0n };
      group.amount += BigInt(transaction.amount.amount);
      groups.set(key, group);
    }
    return [...groups.values()]
      .sort((left, right) =>
        left.amount === right.amount ? 0 : left.amount > right.amount ? -1 : 1,
      )
      .map(({ categoryId, amount }) => {
        const category = MOCK_CATEGORIES.find((row) => row.id === categoryId);
        return {
          category_id: categoryId,
          category_name: category?.name ?? null,
          color_token: category?.colorToken ?? null,
          expense_minor: amount.toString(),
        };
      });
  }

  async activityFlags(from: string, to: string) {
    const filtered = MOCK_TRANSACTIONS.filter((row) => {
      const day = row.date.slice(0, 10);
      return day >= from && day <= to;
    });
    return {
      has_active_irt_transactions: filtered.some(
        (row) => row.amount.currency === "IRT" && row.status === "active",
      ),
      has_non_irt_transactions: filtered.some(
        (row) => row.amount.currency !== "IRT",
      ),
    };
  }

  async transactions(from: string, to: string) {
    const filtered = MOCK_TRANSACTIONS.filter((row) => {
      const date = row.date.slice(0, 10);
      return date >= from && date <= to;
    });
    return {
      rows: filtered
        .filter(
          (row) =>
            row.amount.currency === "IRT" &&
            row.status === "active" &&
            row.type !== "transfer",
        )
        .map(toLedgerTransaction),
      rowsFetched: filtered.filter(
        (row) =>
          row.amount.currency === "IRT" &&
          row.status === "active" &&
          row.type !== "transfer",
      ).length,
      hasNonIrtTransactions: filtered.some(
        (row) => row.amount.currency !== "IRT",
      ),
      hasActiveIrtTransactions: filtered.some(
        (row) => row.amount.currency === "IRT" && row.status === "active",
      ),
    };
  }
}
