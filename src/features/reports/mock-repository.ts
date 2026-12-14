import "server-only";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import { getAccountBalance } from "@/features/accounts/selectors";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import { toLedgerTransaction } from "@/features/shared/ledger-adapter";
import { periodTotals } from "@/lib/ledger";
import { unwrapOrThrow } from "@/lib/money";
import type { ReportsRepository } from "./repository";

// Keeps CI's auth bypass on deterministic mock records with the real selectors.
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
