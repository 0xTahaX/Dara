import type { CurrencyCode } from "@/lib/money/currencies";
import type { LedgerTransaction } from "@/lib/ledger";

export type ReportPeriodTotalsRow = {
  currency_code: CurrencyCode;
  income_minor: string;
  expense_minor: string;
  net_minor: string;
};

export type ReportAccountBalanceRow = {
  account_id: string;
  currency_code: CurrencyCode;
  balance_minor: string;
};

export type ReportTransactionBatch = {
  rows: LedgerTransaction[];
  rowsFetched: number;
  hasNonIrtTransactions: boolean;
  hasActiveIrtTransactions: boolean;
};

export interface ReportsRepository {
  periodTotals(from: string, to: string): Promise<ReportPeriodTotalsRow[]>;
  accountBalances(): Promise<ReportAccountBalanceRow[]>;
  transactions(from: string, to: string): Promise<ReportTransactionBatch>;
}
