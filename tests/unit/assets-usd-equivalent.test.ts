import { describe, expect, it } from "vitest";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import { toUsdCentsFromToman } from "@/features/assets/usd-equivalent";

const now = "2026-12-07T16:29:00.000Z";
const provider: ProviderMarketSnapshot = {
  provider: "نرخ‌سنج",
  status: "ok",
  quotes: [],
};
const quote: MarketQuote = {
  symbol: "nerkhsanj:dollar",
  price: "200",
  currency: "IRT",
  source: "نرخ‌سنج",
  fetchedAt: "2026-12-07T16:28:59.000Z",
  sourceUpdatedAt: "۲۸ آذر ۱۹:۵۸",
  stale: false,
};

const cents = (amount: bigint, rate = quote, state = provider) =>
  toUsdCentsFromToman(amount, rate, state, now)?.amount ?? null;

describe("exact Toman-to-USD display conversion", () => {
  it("rounds half-up at cent boundaries", () => {
    expect(cents(1n)).toBe(1n); // half a cent rounds away from zero
    expect(cents(3n)).toBe(2n); // one and a half cents rounds up
    expect(cents(4n)).toBe(2n);
  });

  it("converts the same dollar rate for rows and aggregate totals", () => {
    const dollarRate = { ...quote, price: "287500" };
    expect(cents(718_750n, dollarRate)).toBe(250n);
    expect(cents(287_500n, dollarRate)! + cents(287_500n, dollarRate)!).toBe(
      cents(575_000n, dollarRate),
    );
  });

  it("supports very large bigint values without precision loss", () => {
    const result = cents(10n ** 35n, { ...quote, price: "1" });
    expect(result).toBe(10n ** 37n);
  });

  it("hides zero/negative values and rejects invalid, stale, or errored dollar rates", () => {
    expect(cents(0n)).toBeNull();
    expect(cents(-1n)).toBeNull();
    expect(cents(10n, { ...quote, price: "0" })).toBeNull();
    expect(cents(10n, { ...quote, price: "-2" })).toBeNull();
    expect(cents(10n, { ...quote, price: "2e4" })).toBeNull();
    expect(cents(10n, { ...quote, stale: true })).toBeNull();
    expect(cents(10n, quote, { ...provider, status: "stale" })).toBeNull();
    expect(cents(10n, quote, { ...provider, status: "error" })).toBeNull();
    expect(
      cents(10n, {
        ...quote,
        fetchedAt: "2026-12-07T16:27:00.000Z",
      }),
    ).toBeNull();
    expect(
      cents(10n, {
        ...quote,
        fetchedAt: "2026-12-07T16:29:01.000Z",
      }),
    ).toBeNull();
  });
});
