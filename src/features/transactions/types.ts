import type { Money } from "@/features/shared/types";

export type TransactionType = "income" | "expense" | "transfer";
export type TransactionStatus = "active" | "void";

type TransactionBase = {
  id: string;
  description: string;
  date: string;
  amount: Money;
  status: TransactionStatus;
  replacesTransactionId?: string;
  replacedByTransactionId?: string;
};

export type IncomeExpenseTransaction = TransactionBase & {
  type: "income" | "expense";
  accountId: string;
  categoryId?: string;
};

export type Transfer = TransactionBase & {
  type: "transfer";
  fromAccountId: string;
  toAccountId: string;
};

export type Transaction = IncomeExpenseTransaction | Transfer;
