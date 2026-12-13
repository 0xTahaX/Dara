import {
  CURRENCY_REGISTRY,
  isCurrencyCode,
  type CurrencyCode,
} from "./currencies";
import { ok, err, type Result } from "./result";
import type { Money } from "./types";

export function money(amount: bigint, currency: string): Result<Money> {
  if (typeof amount !== "bigint") return err({ code: "INVALID_AMOUNT" });
  if (!isCurrencyCode(currency)) {
    return err({ code: "UNKNOWN_CURRENCY", currency });
  }
  return ok({ amount, currency });
}

// Adapts safe integer minor-unit fixtures into the bigint domain model.
export function fromInteger(amount: number, currency: CurrencyCode): Money {
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError("Integer money adapter requires a safe integer.");
  }
  if (!isCurrencyCode(currency)) {
    throw new RangeError(`Unknown currency: ${String(currency)}`);
  }
  return { amount: BigInt(amount), currency };
}

export function zero(currency: CurrencyCode): Money {
  if (!isCurrencyCode(currency)) {
    throw new RangeError(`Unknown currency: ${String(currency)}`);
  }
  return { amount: 0n, currency };
}

function mismatch(left: Money, right: Money) {
  return err({
    code: "CURRENCY_MISMATCH",
    leftCurrency: left.currency,
    rightCurrency: right.currency,
  });
}

export function add(left: Money, right: Money): Result<Money> {
  if (left.currency !== right.currency) return mismatch(left, right);
  return ok({ amount: left.amount + right.amount, currency: left.currency });
}

export function sub(left: Money, right: Money): Result<Money> {
  if (left.currency !== right.currency) return mismatch(left, right);
  return ok({ amount: left.amount - right.amount, currency: left.currency });
}

export function negate(value: Money): Money {
  return { amount: -value.amount, currency: value.currency };
}

export function abs(value: Money): Money {
  return {
    amount: value.amount < 0n ? -value.amount : value.amount,
    currency: value.currency,
  };
}

export function compare(left: Money, right: Money): Result<-1 | 0 | 1> {
  if (left.currency !== right.currency) return mismatch(left, right);
  return ok(
    left.amount < right.amount ? -1 : left.amount > right.amount ? 1 : 0,
  );
}

export function equals(left: Money, right: Money): Result<boolean> {
  if (left.currency !== right.currency) return mismatch(left, right);
  return ok(left.amount === right.amount);
}

export const isZero = (value: Money) => value.amount === 0n;
export const isPositive = (value: Money) => value.amount > 0n;
export const isNegative = (value: Money) => value.amount < 0n;

export function min(left: Money, right: Money): Result<Money> {
  const result = compare(left, right);
  return result.ok ? ok({ ...(result.value <= 0 ? left : right) }) : result;
}

export function max(left: Money, right: Money): Result<Money> {
  const result = compare(left, right);
  return result.ok ? ok(result.value >= 0 ? left : right) : result;
}

export function sum(
  values: readonly Money[],
  currency: CurrencyCode,
): Result<Money> {
  let amount = 0n;
  for (const value of values) {
    if (value.currency !== currency) {
      return err({
        code: "CURRENCY_MISMATCH",
        expectedCurrency: currency,
        actualCurrency: value.currency,
      });
    }
    amount += value.amount;
  }
  return ok({ amount, currency });
}

export function registeredCurrencyDecimals(currency: CurrencyCode): number {
  return CURRENCY_REGISTRY[currency].decimals;
}
