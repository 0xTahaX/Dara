import { describe, expect, it } from "vitest";
import {
  convert,
  convertTotalsToBase,
  invertRate,
  isRateFresh,
  validateExchangeRate,
} from "@/lib/money";
import type { ExchangeRate } from "@/lib/money";

const halfIrtPerDollar: ExchangeRate = {
  base: "USD",
  quote: "IRT",
  rate: { numerator: 1n, denominator: 2n },
  source: "test-feed",
  fetchedAt: "2026-12-01T12:00:00Z",
};

function unwrap<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string } },
): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe("explicit exchange rates", () => {
  it("validates positive rational rates, currency pairs, source and datetime", () => {
    expect(validateExchangeRate(halfIrtPerDollar).ok).toBe(true);
    expect(
      validateExchangeRate({
        ...halfIrtPerDollar,
        rate: { numerator: 0n, denominator: 1n },
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_EXCHANGE_RATE" } });
    expect(
      validateExchangeRate({ ...halfIrtPerDollar, base: "IRT", quote: "IRT" }),
    ).toMatchObject({ ok: false, error: { code: "SAME_CURRENCY_RATE" } });
    expect(
      validateExchangeRate({ ...halfIrtPerDollar, source: " " }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_RATE_SOURCE" } });
    expect(
      validateExchangeRate({ ...halfIrtPerDollar, fetchedAt: "not-date" }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_RATE_DATETIME" } });
    expect(
      validateExchangeRate({
        ...halfIrtPerDollar,
        fetchedAt: "2026-02-30T12:00:00Z",
      }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_RATE_DATETIME" } });
  });

  it("converts with all rounding modes and returns the exact rate used", () => {
    const oneDollar = { amount: 100n, currency: "USD" as const };
    expect(unwrap(convert(oneDollar, halfIrtPerDollar, "floor")).money).toEqual(
      {
        amount: 0n,
        currency: "IRT",
      },
    );
    expect(unwrap(convert(oneDollar, halfIrtPerDollar, "ceil")).money).toEqual({
      amount: 1n,
      currency: "IRT",
    });
    expect(
      unwrap(convert(oneDollar, halfIrtPerDollar, "half_up")).money,
    ).toEqual({ amount: 1n, currency: "IRT" });
    const halfEven = unwrap(convert(oneDollar, halfIrtPerDollar, "half_even"));
    expect(halfEven.money).toEqual({ amount: 0n, currency: "IRT" });
    expect(halfEven.rateUsed).toBe(halfIrtPerDollar);
    expect(
      convert({ amount: 1n, currency: "EUR" }, halfIrtPerDollar, "half_even"),
    ).toMatchObject({ ok: false, error: { code: "RATE_CURRENCY_MISMATCH" } });
  });

  it("inverts a rate and evaluates freshness against an explicit now", () => {
    expect(unwrap(invertRate(halfIrtPerDollar))).toMatchObject({
      base: "IRT",
      quote: "USD",
      rate: { numerator: 2n, denominator: 1n },
    });
    expect(
      unwrap(isRateFresh(halfIrtPerDollar, "2026-12-01T12:00:10Z", 20_000)),
    ).toBe(true);
    expect(
      unwrap(isRateFresh(halfIrtPerDollar, "2026-12-01T12:01:00Z", 20_000)),
    ).toBe(false);
    expect(
      unwrap(isRateFresh(halfIrtPerDollar, "2026-11-30T12:00:00Z", 20_000)),
    ).toBe(false);
  });

  it("requires an explicit rate for every currency in a base conversion", () => {
    const totals = [
      { amount: 250n, currency: "USD" as const },
      { amount: 4n, currency: "IRT" as const },
    ];
    expect(convertTotalsToBase(totals, "IRT", [], "half_even")).toMatchObject({
      ok: false,
      error: {
        code: "MISSING_EXCHANGE_RATES",
        pairs: [{ base: "USD", quote: "IRT" }],
      },
    });
    const converted = unwrap(
      convertTotalsToBase(totals, "IRT", [halfIrtPerDollar], "half_even"),
    );
    expect(converted.money).toEqual({ amount: 5n, currency: "IRT" });
    expect(converted.ratesUsed).toEqual([halfIrtPerDollar]);
  });
});
