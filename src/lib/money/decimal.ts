import { currencyDefinition, isCurrencyCode } from "./currencies";
import { divideRounded, pow10 } from "./integer-math";
import { err, ok, type Result } from "./result";
import type { Money, RoundingMode } from "./types";

function parseDecimal(
  value: string,
): Result<{ coefficient: bigint; scale: number }> {
  const match = /^([+-]?)(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
  if (!match) return err({ code: "INVALID_DECIMAL", value });
  const sign = match[1] === "-" ? -1n : 1n;
  const fraction = match[3] ?? "";
  const digits = `${match[2]}${fraction}`;
  return ok({ coefficient: sign * BigInt(digits), scale: fraction.length });
}

// Multiplies minor units by a strict decimal factor, then rounds to a minor unit.
export function mulDecimal(
  value: Money,
  factor: string,
  rounding: RoundingMode,
): Result<Money> {
  const parsed = parseDecimal(factor);
  if (!parsed.ok) return parsed;
  const amount = divideRounded(
    value.amount * parsed.value.coefficient,
    pow10(parsed.value.scale),
    rounding,
  );
  return ok({ amount, currency: value.currency });
}

export function parseMoney(value: string, currency: string): Result<Money> {
  if (!isCurrencyCode(currency))
    return err({ code: "UNKNOWN_CURRENCY", currency });
  const parsed = parseDecimal(value);
  if (!parsed.ok) return parsed;
  const decimals = currencyDefinition(currency).decimals;
  if (parsed.value.scale > decimals) {
    return err({
      code: "TOO_MANY_DECIMALS",
      currency,
      allowed: decimals,
      received: parsed.value.scale,
    });
  }
  return ok({
    amount: parsed.value.coefficient * pow10(decimals - parsed.value.scale),
    currency,
  });
}

// Emits an ungrouped exact decimal with the currency's registered precision.
export function toDecimalString(value: Money): string {
  const decimals = currencyDefinition(value.currency).decimals;
  const negative = value.amount < 0n;
  const magnitude = negative ? -value.amount : value.amount;
  if (decimals === 0) return `${negative ? "-" : ""}${magnitude}`;
  const digits = magnitude.toString().padStart(decimals + 1, "0");
  const splitAt = digits.length - decimals;
  return `${negative ? "-" : ""}${digits.slice(0, splitAt)}.${digits.slice(splitAt)}`;
}

export function serializeMoney(value: Money): {
  amount: string;
  currency: Money["currency"];
} {
  return { amount: value.amount.toString(), currency: value.currency };
}

export function deserializeMoney(input: unknown): Result<Money> {
  if (typeof input !== "object" || input === null) {
    return err({ code: "INVALID_SERIALIZED_MONEY" });
  }
  const candidate = input as { amount?: unknown; currency?: unknown };
  if (
    typeof candidate.amount !== "string" ||
    !/^-?(0|[1-9]\d*)$/.test(candidate.amount)
  ) {
    return err({ code: "INVALID_SERIALIZED_AMOUNT" });
  }
  if (!isCurrencyCode(candidate.currency)) {
    return err({ code: "UNKNOWN_CURRENCY", currency: candidate.currency });
  }
  return ok({ amount: BigInt(candidate.amount), currency: candidate.currency });
}
