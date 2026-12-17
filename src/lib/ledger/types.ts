import type { CurrencyCode } from "@/lib/money/currencies";
import type { Money } from "@/lib/money/types";

export type LedgerAccount = Readonly<{
  id: string;
  currency: CurrencyCode;
  openingBalance: Money;
}>;

type TransactionBase = Readonly<{
  id: string;
  status: "active" | "void";
  date: string;
  amount: Money;
  categoryId?: string;
  description?: string;
  voidedAt?: string;
}>;

export type LedgerIncome = TransactionBase &
  Readonly<{
    type: "income";
    accountId: string;
  }>;
export type LedgerExpense = TransactionBase &
  Readonly<{
    type: "expense";
    accountId: string;
  }>;
export type LedgerTransfer = TransactionBase &
  Readonly<{
    type: "transfer";
    fromAccountId: string;
    toAccountId: string;
  }>;
export type LedgerTransaction = LedgerIncome | LedgerExpense | LedgerTransfer;
export type LedgerRange = Readonly<{ from: string; to: string }>;
export type TransferOptions = Readonly<{ allowNegativeBalance?: boolean }>;

export type CurrencyTotals = ReadonlyArray<Money>;
export type PeriodTotals = Readonly<{
  income: CurrencyTotals;
  expense: CurrencyTotals;
  net: CurrencyTotals;
}>;
export type ExpenseCategoryTotal = Readonly<{
  categoryId: string;
  amount: Money;
  percentageBp: bigint;
}>;
export type MonthlyPoint = Readonly<{
  month: string;
  income: CurrencyTotals;
  expense: CurrencyTotals;
  net: CurrencyTotals;
}>;
