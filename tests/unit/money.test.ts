import { describe, expect, it } from "vitest";
import {
  CURRENCY_REGISTRY,
  abs,
  add,
  allocate,
  compare,
  deserializeMoney,
  equals,
  fromInteger,
  isNegative,
  isPositive,
  isZero,
  max,
  min,
  money,
  mulDecimal,
  negate,
  parseMoney,
  percentBreakdown,
  ratioBp,
  serializeMoney,
  split,
  sub,
  sum,
  toDecimalString,
  toNumberForDisplay,
  zero,
} from "@/lib/money";
import { formatMoney, formatNumberFa, formatToman } from "@/lib/format/numbers";

function value<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string } },
): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe("bigint money primitives", () => {
  it("registers the supported currencies and rejects unknown codes", () => {
    expect(
      Object.fromEntries(
        Object.entries(CURRENCY_REGISTRY).map(([code, entry]) => [
          code,
          entry.decimals,
        ]),
      ),
    ).toEqual({
      IRT: 0,
      USD: 2,
      EUR: 2,
      AED: 2,
      USDT: 6,
      BTC: 8,
      ETH: 18,
    });
    expect(money(1n, "XYZ")).toMatchObject({
      ok: false,
      error: { code: "UNKNOWN_CURRENCY" },
    });
    expect(fromInteger(25, "IRT")).toEqual({ amount: 25n, currency: "IRT" });
    expect(() => fromInteger(Number.MAX_SAFE_INTEGER + 1, "IRT")).toThrow(
      RangeError,
    );
    expect(zero("BTC")).toEqual({ amount: 0n, currency: "BTC" });
  });

  it("supports signed integer operations and returns mismatch errors", () => {
    const a = { amount: 9_007_199_254_740_993n, currency: "IRT" as const };
    const b = { amount: 7n, currency: "IRT" as const };
    expect(value(add(a, b))).toEqual({
      amount: 9_007_199_254_741_000n,
      currency: "IRT",
    });
    expect(value(sub(a, b))).toEqual({
      amount: 9_007_199_254_740_986n,
      currency: "IRT",
    });
    expect(negate(b)).toEqual({ amount: -7n, currency: "IRT" });
    expect(abs(negate(b))).toEqual(b);
    expect(value(compare(a, b))).toBe(1);
    expect(value(equals(a, a))).toBe(true);
    expect(value(min(a, b))).toEqual(b);
    expect(value(max(a, b))).toEqual(a);
    expect(isPositive(a)).toBe(true);
    expect(isNegative(negate(b))).toBe(true);
    expect(isZero(zero("IRT"))).toBe(true);
    expect(value(sum([], "IRT"))).toEqual(zero("IRT"));
    expect(add(a, { amount: 1n, currency: "USD" })).toMatchObject({
      ok: false,
      error: { code: "CURRENCY_MISMATCH" },
    });
    expect(sum([a], "USD")).toMatchObject({
      ok: false,
      error: { code: "CURRENCY_MISMATCH" },
    });
    expect(compare(a, { amount: 1n, currency: "USD" })).toMatchObject({
      ok: false,
      error: { code: "CURRENCY_MISMATCH" },
    });
    expect(equals(a, { amount: a.amount, currency: "USD" })).toMatchObject({
      ok: false,
      error: { code: "CURRENCY_MISMATCH" },
    });
  });

  it("parses and formats strict currency minor units without floating-point math", () => {
    expect(value(parseMoney("12345.67", "USD"))).toEqual({
      amount: 1_234_567n,
      currency: "USD",
    });
    expect(value(parseMoney("0.00000001", "BTC"))).toEqual({
      amount: 1n,
      currency: "BTC",
    });
    expect(value(parseMoney("1.000000000000000001", "ETH"))).toEqual({
      amount: 1_000_000_000_000_000_001n,
      currency: "ETH",
    });
    expect(parseMoney("1.001", "USD")).toMatchObject({
      ok: false,
      error: { code: "TOO_MANY_DECIMALS" },
    });
    expect(parseMoney("12,000", "USD")).toMatchObject({
      ok: false,
      error: { code: "INVALID_DECIMAL" },
    });
    expect(parseMoney("01.20", "USD")).toMatchObject({
      ok: false,
      error: { code: "INVALID_DECIMAL" },
    });
    expect(toDecimalString({ amount: -1_234_567n, currency: "USD" })).toBe(
      "-12345.67",
    );
    expect(formatNumberFa({ amount: 1_234_567n, currency: "USD" })).toContain(
      "۱۲٬۳۴۵٫۶۷",
    );
    expect(formatToman({ amount: 12_345n, currency: "IRT" })).toBe(
      "۱۲٬۳۴۵ تومان",
    );
    expect(formatMoney({ amount: 12_345n, currency: "USD" })).toContain(
      "۱۲۳٫۴۵",
    );
    expect(toNumberForDisplay({ amount: 1_234n, currency: "USD" })).toEqual({
      ok: true,
      value: 12.34,
    });
    expect(
      toNumberForDisplay({ amount: 9_007_199_254_740_993n, currency: "IRT" }),
    ).toMatchObject({
      ok: false,
      error: { code: "DISPLAY_PRECISION_LOSS" },
    });
  });

  it("allocates exact amounts with deterministic tie handling", () => {
    expect(
      value(allocate({ amount: 10n, currency: "IRT" }, [1n, 1n, 1n])),
    ).toEqual([
      { amount: 4n, currency: "IRT" },
      { amount: 3n, currency: "IRT" },
      { amount: 3n, currency: "IRT" },
    ]);
    expect(value(split({ amount: -5n, currency: "IRT" }, 2))).toEqual([
      { amount: -3n, currency: "IRT" },
      { amount: -2n, currency: "IRT" },
    ]);
    expect(allocate({ amount: 2n, currency: "IRT" }, [0n, 0n])).toMatchObject({
      ok: false,
      error: { code: "ZERO_ALLOCATION_RATIO" },
    });
    expect(split({ amount: 1n, currency: "IRT" }, 0)).toMatchObject({
      ok: false,
      error: { code: "INVALID_PART_COUNT" },
    });
  });

  it("allocates a percentage breakdown to exactly 10,000 basis points", () => {
    const breakdown = value(
      percentBreakdown([
        { id: "first", amount: { amount: 1n, currency: "IRT" as const } },
        { id: "second", amount: { amount: 1n, currency: "IRT" as const } },
        { id: "third", amount: { amount: 1n, currency: "IRT" as const } },
      ]),
    );
    expect(breakdown.map((item) => item.percentageBp)).toEqual([
      3334n,
      3333n,
      3333n,
    ]);
    expect(
      breakdown.reduce((total, item) => total + item.percentageBp, 0n),
    ).toBe(10_000n);
    expect(percentBreakdown([])).toEqual({ ok: true, value: [] });
    expect(percentBreakdown([{ amount: zero("IRT") }])).toMatchObject({
      ok: false,
      error: { code: "ZERO_TOTAL" },
    });
    expect(
      value(
        ratioBp(
          { amount: 1n, currency: "IRT" },
          { amount: 3n, currency: "IRT" },
        ),
      ),
    ).toBe(3333n);
    expect(
      value(ratioBp({ amount: 1n, currency: "IRT" }, zero("IRT"))),
    ).toBeNull();
  });

  it("supports decimal multiplication with explicit signed rounding rules", () => {
    const one = { amount: 1n, currency: "IRT" as const };
    expect(value(mulDecimal(one, "0.5", "floor")).amount).toBe(0n);
    expect(value(mulDecimal(one, "0.5", "ceil")).amount).toBe(1n);
    expect(value(mulDecimal(one, "0.5", "half_up")).amount).toBe(1n);
    expect(value(mulDecimal(one, "0.5", "half_even")).amount).toBe(0n);
    expect(
      value(mulDecimal({ ...one, amount: 3n }, "0.5", "half_even")).amount,
    ).toBe(2n);
    expect(
      value(mulDecimal({ ...one, amount: -1n }, "0.5", "half_up")).amount,
    ).toBe(-1n);
    expect(mulDecimal(one, "1e-3", "floor")).toMatchObject({
      ok: false,
      error: { code: "INVALID_DECIMAL" },
    });
  });

  it("serializes bigint amount strings and round-trips them", () => {
    const original = {
      amount: -123_456_789_012_345_678_901n,
      currency: "ETH" as const,
    };
    const serialized = serializeMoney(original);
    expect(serialized.amount).toBe("-123456789012345678901");
    expect(value(deserializeMoney(serialized))).toEqual(original);
    expect(deserializeMoney({ amount: "1.2", currency: "USD" })).toMatchObject({
      ok: false,
      error: { code: "INVALID_SERIALIZED_AMOUNT" },
    });
  });
});
