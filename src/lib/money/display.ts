import { currencyDefinition } from "./currencies";
import { parseMoney, toDecimalString } from "./decimal";
import { err, ok, type Result } from "./result";
import type { Money } from "./types";

// Converts only when the displayed decimal can round-trip to the same minor units.
export function toNumberForDisplay(value: Money): Result<number> {
  const decimal = toDecimalString(value);
  const number = Number(decimal);
  if (!Number.isFinite(number)) return err({ code: "DISPLAY_PRECISION_LOSS" });
  const roundedText = number.toFixed(
    currencyDefinition(value.currency).decimals,
  );
  const roundTrip = parseMoney(roundedText, value.currency);
  if (!roundTrip.ok || roundTrip.value.amount !== value.amount) {
    return err({ code: "DISPLAY_PRECISION_LOSS" });
  }
  return ok(number);
}

// Converts basis points to a number only for legacy, number-returning UI contracts.
export function basisPointsToNumberForDisplay(value: bigint): Result<number> {
  if (
    value > BigInt(Number.MAX_SAFE_INTEGER) ||
    value < BigInt(Number.MIN_SAFE_INTEGER)
  ) {
    return err({ code: "DISPLAY_PRECISION_LOSS" });
  }
  return ok(Number(value) / 100);
}

// Renders basis points as a fixed, exact two-decimal percentage for labels/legends.
export function formatBasisPointsForDisplay(value: bigint): string {
  const sign = value < 0n ? "-" : "";
  const magnitude = value < 0n ? -value : value;
  return `${sign}${magnitude / 100n}.${String(magnitude % 100n).padStart(2, "0")}`;
}

// Preserves number-returning legacy selector precision at the presentation boundary.
export function legacyPercentageNumberForDisplay(
  part: bigint,
  total: bigint,
): number {
  if (total === 0n) return 0;
  const safeLimit = BigInt(Number.MAX_SAFE_INTEGER);
  const absolutePart = part < 0n ? -part : part;
  const absoluteTotal = total < 0n ? -total : total;
  if (absolutePart <= safeLimit && absoluteTotal <= safeLimit) {
    return (Number(part) / Number(total)) * 100;
  }
  const numerator = part * 10_000n;
  const denominator = total < 0n ? -total : total;
  const signedNumerator = total < 0n ? -numerator : numerator;
  const basisPoints = signedNumerator / denominator;
  return Number(basisPoints) / 100;
}

export function formatMoneyDecimal(value: Money): string {
  return toDecimalString(value);
}
