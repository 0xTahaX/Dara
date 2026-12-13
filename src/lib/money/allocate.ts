import { err, ok, type Result } from "./result";
import type { Money } from "./types";

// Splits by non-negative integer weights; remainder ties go to earlier entries.
export function allocate(
  total: Money,
  ratios: readonly bigint[],
): Result<Money[]> {
  if (ratios.length === 0) return err({ code: "EMPTY_ALLOCATION" });
  if (ratios.some((ratio) => ratio < 0n)) {
    return err({ code: "INVALID_ALLOCATION_RATIO" });
  }
  const denominator = ratios.reduce((sum, ratio) => sum + ratio, 0n);
  if (denominator === 0n) return err({ code: "ZERO_ALLOCATION_RATIO" });
  const sign = total.amount < 0n ? -1n : 1n;
  const magnitude = total.amount < 0n ? -total.amount : total.amount;
  const shares = ratios.map((ratio, index) => {
    const numerator = magnitude * ratio;
    return {
      index,
      amount: numerator / denominator,
      remainder: numerator % denominator,
    };
  });
  let remaining =
    magnitude - shares.reduce((sum, part) => sum + part.amount, 0n);
  const priority = [...shares].sort((left, right) => {
    if (left.remainder === right.remainder) return left.index - right.index;
    return left.remainder > right.remainder ? -1 : 1;
  });
  for (let index = 0; remaining > 0n; index += 1, remaining -= 1n) {
    const target = priority[index % priority.length];
    if (target) target.amount += 1n;
  }
  return ok(
    shares.map((part) => ({
      amount: part.amount * sign,
      currency: total.currency,
    })),
  );
}

export function split(total: Money, parts: number): Result<Money[]> {
  if (!Number.isSafeInteger(parts) || parts < 1) {
    return err({ code: "INVALID_PART_COUNT", parts });
  }
  return allocate(
    total,
    Array.from({ length: parts }, () => 1n),
  );
}
