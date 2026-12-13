import type { Money } from "@/features/shared/types";
import { ratioBp, sub, unwrapOrThrow } from "@/lib/money";
import { legacyPercentageNumberForDisplay } from "@/lib/money/display";
import { legacyMoneyFromNumber } from "@/features/shared/ledger-adapter";
import type { MonthlyTrendPoint } from "@/features/transactions/selectors";

// Calculates signed savings share in basis points, then adapts it for display.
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

// Selects the best net month using exact integer comparison, not number subtraction.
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
