import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  add,
  allocate,
  convert,
  percentBreakdown,
  ratioBp,
  sub,
} from "@/lib/money";
import type { ExchangeRate } from "@/lib/money";
import type { Money } from "@/lib/money";

const usdToEur: ExchangeRate = {
  base: "USD",
  quote: "EUR",
  rate: { numerator: 7n, denominator: 5n },
  source: "property-test",
  fetchedAt: "2026-12-01T12:00:00Z",
};
const eurToUsd: ExchangeRate = {
  ...usdToEur,
  base: "EUR",
  quote: "USD",
  rate: { numerator: 5n, denominator: 7n },
};

function unwrap<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string } },
): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe("money algebraic properties", () => {
  it("add followed by subtract returns the original amount", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 24n), max: 10n ** 24n }),
        fc.bigInt({ min: -(10n ** 24n), max: 10n ** 24n }),
        (left, right) => {
          const a: Money = { amount: left, currency: "IRT" };
          const b: Money = { amount: right, currency: "IRT" };
          expect(unwrap(sub(unwrap(add(a, b)), b))).toEqual(a);
        },
      ),
    );
  });

  it("allocations preserve every non-negative total without negative parts", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 0n, max: 10n ** 24n }),
        fc
          .array(fc.bigInt({ min: 0n, max: 1_000_000n }), {
            minLength: 1,
            maxLength: 12,
          })
          .filter((weights) => weights.some((weight) => weight > 0n)),
        (amount, weights) => {
          const parts = unwrap(allocate({ amount, currency: "IRT" }, weights));
          expect(parts.every((part) => part.amount >= 0n)).toBe(true);
          expect(parts.reduce((sum, part) => sum + part.amount, 0n)).toBe(
            amount,
          );
        },
      ),
    );
  });

  it("percent breakdowns always allocate exactly 10,000 basis points", () => {
    fc.assert(
      fc.property(
        fc
          .array(fc.bigInt({ min: 0n, max: 10n ** 18n }), {
            minLength: 1,
            maxLength: 20,
          })
          .filter((amounts) => amounts.some((amount) => amount > 0n)),
        (amounts) => {
          const result = unwrap(
            percentBreakdown(
              amounts.map((amount, id) => ({
                id,
                amount: { amount, currency: "IRT" as const },
              })),
            ),
          );
          expect(
            result.reduce((sum, item) => sum + item.percentageBp, 0n),
          ).toBe(10_000n);
        },
      ),
    );
  });

  it("ratio results are always finite integer basis points or null", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }),
        fc.bigInt({ min: -(10n ** 30n), max: 10n ** 30n }),
        (part, total) => {
          const result = unwrap(
            ratioBp(
              { amount: part, currency: "IRT" },
              { amount: total, currency: "IRT" },
            ),
          );
          expect(result === null || typeof result === "bigint").toBe(true);
        },
      ),
    );
  });

  it("same-decimal conversion round trips stay within one minor unit", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: -(10n ** 12n), max: 10n ** 12n }),
        (amount) => {
          const start = { amount, currency: "USD" as const };
          const forward = unwrap(convert(start, usdToEur, "half_even"));
          const back = unwrap(convert(forward.money, eurToUsd, "half_even"));
          const difference = back.money.amount - start.amount;
          expect(difference >= -1n && difference <= 1n).toBe(true);
        },
      ),
    );
  });
});
