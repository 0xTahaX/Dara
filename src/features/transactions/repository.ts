import { MOCK_TRANSACTIONS } from "./mock-data";
import type { Transaction } from "./types";
import { paginateTransactionRows } from "./pagination";

export type TransactionListFilters = {
  fromDate?: string;
  toDate?: string;
  type?: Transaction["type"];
  categoryId?: string;
  accountId?: string;
  query?: string;
  page?: number;
  pageSize?: number;
  transactionId?: string;
};

export type TransactionPage = {
  items: Transaction[];
  page: number;
  pageSize: number;
  total: number;
};

export interface TransactionsRepository {
  list(filters?: TransactionListFilters): Promise<Transaction[]>;
  recent(): Promise<Transaction[]>;
  page?(filters?: TransactionListFilters): Promise<TransactionPage>;
  create?(input: {
    type: "income" | "expense";
    date: string;
    amountMinor: string;
    accountId: string;
    categoryId: string;
    description: string | null;
    idempotencyKey: string;
  }): Promise<string>;
  transfer?(input: {
    date: string;
    amountMinor: string;
    fromAccountId: string;
    toAccountId: string;
    description: string | null;
    idempotencyKey: string;
  }): Promise<string>;
  void?(transactionId: string, reason?: string): Promise<string>;
  amend?(input: {
    transactionId: string;
    type: Transaction["type"];
    date: string;
    amountMinor: string;
    accountId: string | null;
    categoryId: string | null;
    fromAccountId: string | null;
    toAccountId: string | null;
    description: string | null;
    voidReason: string;
    idempotencyKey: string;
  }): Promise<string>;
  periodTotals?(fromDate: string, toDate: string): Promise<unknown>;
}

// Exposes mock ledger records behind the future-swappable repository contract.
export class MockTransactionsRepository implements TransactionsRepository {
  async list(filters: TransactionListFilters = {}) {
    return MOCK_TRANSACTIONS.map((transaction) => ({ ...transaction })).filter(
      (tx) =>
        (!filters.fromDate || tx.date >= filters.fromDate) &&
        (!filters.toDate || tx.date <= filters.toDate) &&
        (!filters.transactionId || tx.id === filters.transactionId),
    );
  }

  async recent() {
    // Keep mock dashboard activity aligned with the bounded live query.
    const rows = await this.list();
    return rows
      .sort((left, right) => right.date.localeCompare(left.date))
      .slice(0, 5);
  }

  async page(filters: TransactionListFilters = {}): Promise<TransactionPage> {
    const rows = await this.list(filters);
    const filtered = rows.filter(
      (tx) =>
        (!filters.type || tx.type === filters.type) &&
        (!filters.categoryId ||
          (tx.type !== "transfer" && tx.categoryId === filters.categoryId)) &&
        (!filters.accountId ||
          (tx.type === "transfer"
            ? tx.fromAccountId === filters.accountId ||
              tx.toAccountId === filters.accountId
            : tx.accountId === filters.accountId)) &&
        (!filters.query ||
          tx.description
            .toLocaleLowerCase("fa-IR")
            .includes(filters.query.toLocaleLowerCase("fa-IR"))),
    );
    return paginateTransactionRows(filtered, filters.page);
  }
}

export const transactionsRepository: TransactionsRepository =
  new MockTransactionsRepository();
