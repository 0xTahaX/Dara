import type { Money } from "@/features/shared/types";
import { fromInteger, ratioBp, sub, unwrapOrThrow } from "@/lib/money";
import { legacyPercentageNumberForDisplay } from "@/lib/money/display";
import {
  legacyMoneyFromNumber,
  toLegacyMoney,
} from "@/features/shared/ledger-adapter";
import type { MonthlyTrendPoint } from "@/features/transactions/selectors";
import type { Money as CoreMoney } from "@/lib/money";
import { savingsRateBp as calculateSavingsRateBp } from "@/lib/ledger";

// Public report contract: savings share as exact signed integer basis points.
export function getSavingsRateBp(income: Money, expense: Money): bigint | null {
  const result = calculateSavingsRateBp(
    fromInteger(income.amount, income.currency),
    fromInteger(expense.amount, expense.currency),
  );
  return unwrapOrThrow(result);
}

// Legacy compatibility adapter retained for the Phase 5-A golden contract.
export function getSavingsRate(income: Money, net: Money): number {
  if (income.currency !== net.currency) {
    throw new Error("Savings rate cannot combine different currencies.");
  }
  if (income.amount <= 0) return 0;
  const ratio = unwrapOrThrow(
    ratioBp(
      legacyMoneyFromNumber(net.amount),
      legacyMoneyFromNumber(income.amount),
    ),
  );
  if (ratio === null) return 0;
  return legacyPercentageNumberForDisplay(
    BigInt(net.amount),
    BigInt(income.amount),
  );
}

// Selects the best net month with exact integer comparison. On ties, the first
// month in the supplied (normally chronological) trend wins deterministically.
export function getBestMonth(
  trend: readonly MonthlyTrendPoint[],
): MonthlyTrendPoint | undefined {
  return trend.reduce<MonthlyTrendPoint | undefined>((best, current) => {
    if (!best) return current;
    const currentNet = unwrapOrThrow(
      sub(
        legacyMoneyFromNumber(current.income),
        legacyMoneyFromNumber(current.expense),
      ),
    );
    const bestNet = unwrapOrThrow(
      sub(
        legacyMoneyFromNumber(best.income),
        legacyMoneyFromNumber(best.expense),
      ),
    );
    return currentNet.amount > bestNet.amount ? current : best;
  }, undefined);
}

// Converts the selected trend point to exact legacy IRT money only at the UI edge.
export function getBestMonthNet(month: MonthlyTrendPoint): Money {
  const net: CoreMoney = unwrapOrThrow(
    sub(
      legacyMoneyFromNumber(month.income),
      legacyMoneyFromNumber(month.expense),
    ),
  );
  return toLegacyMoney(net);
}
