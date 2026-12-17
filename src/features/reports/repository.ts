import type { Category } from "@/features/categories/types";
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

export type ReportMonthRange = { month: string; from: string; to: string };

export type ReportMonthlyTotalsRow = ReportMonthRange & {
  income_minor: string;
  expense_minor: string;
  net_minor: string;
};

export type ReportCategoryTotalsRow = {
  category_id: string | null;
  category_name: string | null;
  color_token: Category["colorToken"] | null;
  expense_minor: string;
};

export type ReportActivityFlags = {
  has_active_irt_transactions: boolean;
  has_non_irt_transactions: boolean;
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
  monthlyTotals(ranges: ReportMonthRange[]): Promise<ReportMonthlyTotalsRow[]>;
  categoryTotals(from: string, to: string): Promise<ReportCategoryTotalsRow[]>;
  activityFlags(from: string, to: string): Promise<ReportActivityFlags>;
  transactions(from: string, to: string): Promise<ReportTransactionBatch>;
}
