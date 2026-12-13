import { isIsoDate } from "@/lib/format/jalali-date";
import {
  currencyDefinition,
  isCurrencyCode,
  type CurrencyCode,
} from "./currencies";
import { divideRounded, pow10 } from "./integer-math";
import { add } from "./operations";
import { err, ok, type Result } from "./result";
import type { Money, RoundingMode } from "./types";

export type ExchangeRate = Readonly<{
  base: CurrencyCode;
  quote: CurrencyCode;
  rate: Readonly<{ numerator: bigint; denominator: bigint }>;
  source: string;
  fetchedAt: string;
}>;

function isValidIsoDateTime(value: string) {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    );
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  if (!isIsoDate(match[1] ?? "")) return false;
  return (
    (match[2] ?? "00") < "24" &&
    (match[3] ?? "00") < "60" &&
    (match[4] ?? "00") < "60" &&
    (match[6] ?? "00") < "24" &&
    (match[7] ?? "00") < "60"
  );
}

export function validateExchangeRate(rate: ExchangeRate): Result<ExchangeRate> {
  if (!isCurrencyCode(rate.base))
    return err({ code: "UNKNOWN_CURRENCY", currency: rate.base });
  if (!isCurrencyCode(rate.quote))
    return err({ code: "UNKNOWN_CURRENCY", currency: rate.quote });
  if (rate.base === rate.quote) return err({ code: "SAME_CURRENCY_RATE" });
  if (rate.rate.numerator <= 0n || rate.rate.denominator <= 0n) {
    return err({ code: "INVALID_EXCHANGE_RATE" });
  }
  if (!rate.source.trim()) return err({ code: "INVALID_RATE_SOURCE" });
  if (!isValidIsoDateTime(rate.fetchedAt))
    return err({ code: "INVALID_RATE_DATETIME" });
  return ok(rate);
}

// Converts only in the declared direction and preserves the exact rate used.
export function convert(
  value: Money,
  rate: ExchangeRate,
  rounding: RoundingMode,
): Result<{ money: Money; rateUsed: ExchangeRate }> {
  const valid = validateExchangeRate(rate);
  if (!valid.ok) return valid;
  if (value.currency !== rate.base) {
    return err({
      code: "RATE_CURRENCY_MISMATCH",
      expected: rate.base,
      actual: value.currency,
    });
  }
  const numerator =
    value.amount *
    rate.rate.numerator *
    pow10(currencyDefinition(rate.quote).decimals);
  const denominator =
    rate.rate.denominator * pow10(currencyDefinition(rate.base).decimals);
  return ok({
    money: {
      amount: divideRounded(numerator, denominator, rounding),
      currency: rate.quote,
    },
    rateUsed: rate,
  });
}

export function invertRate(rate: ExchangeRate): Result<ExchangeRate> {
  const valid = validateExchangeRate(rate);
  if (!valid.ok) return valid;
  return ok({
    ...rate,
    base: rate.quote,
    quote: rate.base,
    rate: {
      numerator: rate.rate.denominator,
      denominator: rate.rate.numerator,
    },
  });
}

// Uses explicit timestamps; future-dated and expired rates are not fresh.
export function isRateFresh(
  rate: ExchangeRate,
  now: string,
  maxAgeMs: number,
): Result<boolean> {
  const valid = validateExchangeRate(rate);
  if (!valid.ok) return valid;
  if (!isValidIsoDateTime(now) || !Number.isFinite(maxAgeMs) || maxAgeMs < 0) {
    return err({ code: "INVALID_FRESHNESS_ARGUMENT" });
  }
  const age = Date.parse(now) - Date.parse(rate.fetchedAt);
  return ok(age >= 0 && age <= maxAgeMs);
}

export type BaseCurrencyConversion = {
  money: Money;
  ratesUsed: ExchangeRate[];
};

// Converts each currency explicitly; only direct or inverse rates are considered.
export function convertTotalsToBase(
  totals: readonly Money[],
  base: CurrencyCode,
  rates: readonly ExchangeRate[],
  rounding: RoundingMode = "half_even",
): Result<BaseCurrencyConversion> {
  let converted: Money = { amount: 0n, currency: base };
  const ratesUsed: ExchangeRate[] = [];
  const missingPairs: Array<{ base: CurrencyCode; quote: CurrencyCode }> = [];
  for (const total of totals) {
    if (total.currency === base) {
      const next = add(converted, total);
      if (!next.ok) return next;
      converted = next.value;
      continue;
    }
    const direct = rates.find(
      (candidate) =>
        candidate.base === total.currency && candidate.quote === base,
    );
    let selected = direct;
    if (!direct) {
      const inverseSource = rates.find(
        (candidate) =>
          candidate.base === base && candidate.quote === total.currency,
      );
      if (inverseSource) {
        const inverse = invertRate(inverseSource);
        if (!inverse.ok) return inverse;
        selected = inverse.value;
      }
    }
    if (!selected) {
      missingPairs.push({ base: total.currency, quote: base });
      continue;
    }
    const result = convert(total, selected, rounding);
    if (!result.ok) return result;
    const next = add(converted, result.value.money);
    if (!next.ok) return next;
    converted = next.value;
    ratesUsed.push(result.value.rateUsed);
  }
  if (missingPairs.length)
    return err({ code: "MISSING_EXCHANGE_RATES", pairs: missingPairs });
  return ok({ money: converted, ratesUsed });
}
