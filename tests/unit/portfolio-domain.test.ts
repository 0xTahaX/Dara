import { describe, expect, it } from "vitest";
import type { Money } from "@/lib/money";
import {
  getPortfolioSummary,
  portfolioDistribution,
  tradeNotional,
  tradeCurrentValue,
  tradeProfitLoss,
  PORTFOLIO_QUANTITY_ROUNDING,
  type Trade,
} from "@/features/portfolio/domain";

const m = (amount: bigint, currency: Money["currency"] = "IRT"): Money => ({
  amount,
  currency,
});
const trade = (overrides: Partial<Trade> = {}): Trade => ({
  id: "trade-a",
  symbol: "BTC",
  name: "بیت‌کوین نمونه",
  side: "buy",
  quantity: "1.5",
  pricePerUnit: m(100n),
  fee: m(5n),
  date: "2026-12-01",
  status: "closed",
  exitPricePerUnit: m(110n),
  ...overrides,
});

describe("portfolio domain", () => {
  it("uses decimal multiplication with explicit half-even rounding and keeps large values exact", () => {
    const fractional = trade({
      quantity: "0.00000001",
      pricePerUnit: m(1_234_567_890n, "BTC"),
      fee: m(0n, "BTC"),
      exitPricePerUnit: undefined,
      status: "open",
    });
    expect(PORTFOLIO_QUANTITY_ROUNDING).toBe("half_even");
    expect(tradeNotional(fractional)).toEqual({
      ok: true,
      value: m(12n, "BTC"),
    });
    const huge = trade({
      quantity: "100000000000000000000.00000001",
      pricePerUnit: m(9_007_199_254_741_000n),
      status: "open",
      exitPricePerUnit: undefined,
    });
    const hugeNotional = tradeNotional(huge);
    expect(hugeNotional.ok).toBe(true);
    if (hugeNotional.ok) {
      expect(hugeNotional.value.amount).toBeGreaterThan(
        BigInt(Number.MAX_SAFE_INTEGER),
      );
      const repeat = tradeNotional(huge);
      expect(repeat.ok).toBe(true);
      if (repeat.ok)
        expect(hugeNotional.value.amount).toBe(repeat.value.amount);
    }
  });

  it("uses a user-confirmed mark for open-position value while keeping entry cost basis unchanged", () => {
    const open = trade({
      status: "open",
      exitPricePerUnit: undefined,
      quantity: "1.5",
      pricePerUnit: m(100n),
      markPricePerUnit: m(200n),
    });
    expect(tradeNotional(open)).toEqual({ ok: true, value: m(150n) });
    expect(tradeCurrentValue(open)).toEqual({ ok: true, value: m(300n) });
    const summary = getPortfolioSummary([open], "all", "2026-12-07");
    expect(summary).toMatchObject({
      ok: true,
      value: { openPositionsValue: m(300n), portfolioValue: m(300n) },
    });
  });

  it("includes fees in realized P&L, excludes breakeven from wins, and returns null with no closed trades", () => {
    expect(tradeProfitLoss(trade())).toEqual({ ok: true, value: m(10n) });
    const breakEven = trade({ fee: m(15n), exitPricePerUnit: m(110n) });
    expect(tradeProfitLoss(breakEven)).toEqual({ ok: true, value: m(0n) });
    const noTrades = getPortfolioSummary([], "all", "2026-12-07");
    expect(noTrades).toMatchObject({
      ok: true,
      value: {
        winRateBasisPoints: null,
        returnBasisPoints: null,
        closedTrades: 0n,
      },
    });
    const openOnly = getPortfolioSummary(
      [trade({ status: "open", exitPricePerUnit: undefined })],
      "all",
      "2026-12-07",
    );
    expect(openOnly).toMatchObject({
      ok: true,
      value: { winRateBasisPoints: null, closedTrades: 0n },
    });
  });

  it("computes exact winning rate and largest-remainder position shares", () => {
    const trades = [
      trade({
        id: "win",
        quantity: "1",
        pricePerUnit: m(100n),
        fee: m(0n),
        exitPricePerUnit: m(120n),
      }),
      trade({
        id: "loss",
        symbol: "ETH",
        quantity: "1",
        pricePerUnit: m(100n),
        fee: m(0n),
        exitPricePerUnit: m(90n),
      }),
      trade({
        id: "open-a",
        symbol: "A",
        status: "open",
        quantity: "1",
        pricePerUnit: m(1n),
        fee: m(0n),
        exitPricePerUnit: undefined,
      }),
      trade({
        id: "open-b",
        symbol: "B",
        status: "open",
        quantity: "1",
        pricePerUnit: m(1n),
        fee: m(0n),
        exitPricePerUnit: undefined,
      }),
      trade({
        id: "open-c",
        symbol: "C",
        status: "open",
        quantity: "1",
        pricePerUnit: m(1n),
        fee: m(0n),
        exitPricePerUnit: undefined,
      }),
    ];
    const summary = getPortfolioSummary(trades, "all", "2026-12-07");
    expect(summary).toMatchObject({
      ok: true,
      value: {
        winningTrades: 1n,
        closedTrades: 2n,
        winRateBasisPoints: 5_000n,
      },
    });
    if (!summary.ok) return;
    const shares = portfolioDistribution(summary.value);
    expect(shares).toMatchObject({ ok: true });
    if (shares.ok)
      expect(
        shares.value.reduce((sum, item) => sum + item.percentageBp, 0n),
      ).toBe(10_000n);
  });

  it("rejects invalid quantity and currency mixing with Result errors", () => {
    expect(tradeNotional(trade({ quantity: "1e3" }))).toMatchObject({
      ok: false,
      error: { code: "INVALID_QUANTITY" },
    });
    expect(tradeNotional(trade({ quantity: "-1" }))).toMatchObject({
      ok: false,
      error: { code: "INVALID_QUANTITY" },
    });
    expect(tradeNotional(trade({ pricePerUnit: m(0n) }))).toMatchObject({
      ok: false,
      error: { code: "INVALID_PRICE" },
    });
    expect(
      getPortfolioSummary(
        [
          trade({ id: "irt" }),
          trade({
            id: "usd",
            symbol: "USD",
            pricePerUnit: m(100n, "USD"),
            fee: m(0n, "USD"),
            exitPricePerUnit: m(101n, "USD"),
          }),
        ],
        "all",
        "2026-12-07",
      ),
    ).toMatchObject({ ok: false, error: { code: "CURRENCY_MISMATCH" } });
  });
});
