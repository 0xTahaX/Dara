import type { RoundingMode } from "./types";

export function pow10(exponent: number): bigint {
  return 10n ** BigInt(exponent);
}

// Applies a documented rounding rule to a signed rational number.
export function divideRounded(
  numerator: bigint,
  denominator: bigint,
  rounding: RoundingMode,
): bigint {
  if (denominator <= 0n) throw new RangeError("Denominator must be positive.");
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  if (remainder === 0n) return quotient;
  const direction = numerator < 0n ? -1n : 1n;
  if (rounding === "floor") return numerator < 0n ? quotient - 1n : quotient;
  if (rounding === "ceil") return numerator > 0n ? quotient + 1n : quotient;
  const twiceRemainder = (remainder < 0n ? -remainder : remainder) * 2n;
  if (twiceRemainder < denominator) return quotient;
  if (twiceRemainder > denominator) return quotient + direction;
  if (rounding === "half_up") return quotient + direction;
  return (quotient < 0n ? -quotient : quotient) % 2n === 0n
    ? quotient
    : quotient + direction;
}

export function floorDivide(numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new RangeError("Cannot divide by zero.");
  if (denominator < 0n) return floorDivide(-numerator, -denominator);
  const quotient = numerator / denominator;
  return numerator < 0n && numerator % denominator !== 0n
    ? quotient - 1n
    : quotient;
}
