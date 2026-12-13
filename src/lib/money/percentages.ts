import { floorDivide } from "./integer-math";
import { err, ok, type Result } from "./result";
import type { Money } from "./types";

// Returns floor((part / total) * 10,000); zero denominator is undefined.
export function ratioBp(part: Money, total: Money): Result<bigint | null> {
  if (part.currency !== total.currency) {
    return err({
      code: "CURRENCY_MISMATCH",
      leftCurrency: part.currency,
      rightCurrency: total.currency,
    });
  }
  if (total.amount === 0n) return ok(null);
  let numerator = part.amount * 10_000n;
  let denominator = total.amount;
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  return ok(floorDivide(numerator, denominator));
}

// Allocates 10,000 basis points exactly; ties follow input order.
export function percentBreakdown<T extends { amount: Money }>(
  items: readonly T[],
): Result<Array<T & { percentageBp: bigint }>> {
  if (items.length === 0) return ok([]);
  const currency = items[0]?.amount.currency;
  if (!currency) return ok([]);
  let total = 0n;
  for (const item of items) {
    if (item.amount.currency !== currency) {
      return err({
        code: "CURRENCY_MISMATCH",
        expectedCurrency: currency,
        actualCurrency: item.amount.currency,
      });
    }
    if (item.amount.amount < 0n) {
      return err({ code: "NEGATIVE_AMOUNT_IN_BREAKDOWN" });
    }
    total += item.amount.amount;
  }
  if (total === 0n) return err({ code: "ZERO_TOTAL" });

  const values = items.map((item, index) => {
    const numerator = item.amount.amount * 10_000n;
    return {
      index,
      percentageBp: numerator / total,
      remainder: numerator % total,
    };
  });
  const assigned = values.reduce((sum, item) => sum + item.percentageBp, 0n);
  let remaining = 10_000n - assigned;
  const priority = [...values].sort((left, right) => {
    if (left.remainder === right.remainder) return left.index - right.index;
    return left.remainder > right.remainder ? -1 : 1;
  });
  for (let index = 0; remaining > 0n; index += 1, remaining -= 1n) {
    const target = priority[index % priority.length];
    if (target) target.percentageBp += 1n;
  }
  const byIndex = new Map(
    values.map((value) => [value.index, value.percentageBp]),
  );
  return ok(
    items.map((item, index) => ({
      ...item,
      percentageBp: byIndex.get(index) ?? 0n,
    })),
  );
}
