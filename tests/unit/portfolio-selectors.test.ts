import { describe, expect, it } from "vitest";
import {
  getPortfolioDistribution,
  getPortfolioSummary,
  getTradeProfitLoss,
} from "@/features/portfolio/selectors";
import type { Trade } from "@/features/portfolio/types";

const trade = (overrides: Partial<Trade> = {}): Trade => ({
  id: "one",
  symbol: "SAMPLE",
  name: "نمونه",
  side: "buy",
  quantity: 1_000,
  pricePerUnit: { amount: 100, currency: "IRT" },
  fee: { amount: 10, currency: "IRT" },
  date: "2026-12-01",
  status: "closed",
  exitPricePerUnit: { amount: 120, currency: "IRT" },
  ...overrides,
});

describe("portfolio selectors", () => {
  it("includes fees in closed P&L and derives return and win rate", () => {
    const summary = getPortfolioSummary([trade()], "all", "2026-12-07");
    expect(getTradeProfitLoss(trade()).amount).toBe(10);
    expect(summary.realizedProfitLoss.amount).toBe(10);
    expect(summary.realizedCostBasis.amount).toBe(110);
    expect(summary.returnBasisPoints).toBe(909n);
    expect(summary.winRateBasisPoints).toBe(10_000n);
    expect(summary.winningTrades).toBe(1);
  });

  it("totals open position value consistently with the position list", () => {
    const trades = [
      trade({
        id: "open-a",
        status: "open",
        exitPricePerUnit: undefined,
        quantity: 1_500,
      }),
      trade({
        id: "open-b",
        status: "open",
        exitPricePerUnit: undefined,
        quantity: 500,
      }),
    ];
    const summary = getPortfolioSummary(trades, "all", "2026-12-07");
    expect(summary.openPositionsValue.amount).toBe(200);
    expect(
      summary.positions.reduce((sum, item) => sum + item.openValue.amount, 0),
    ).toBe(200);
    expect(
      getPortfolioDistribution(summary).reduce(
        (sum, item) => sum + item.percentageBasisPoints,
        0n,
      ),
    ).toBe(10_000n);
    expect(summary.portfolioValue.amount).toBe(200);
  });

  it("returns null rates when there are no closed trades and handles zero trades", () => {
    const empty = getPortfolioSummary([], "all", "2026-12-07");
    expect(empty.portfolioValue.amount).toBe(0);
    expect(empty.winRateBasisPoints).toBeNull();
    expect(empty.returnBasisPoints).toBeNull();
    const openOnly = getPortfolioSummary(
      [trade({ status: "open", exitPricePerUnit: undefined })],
      "all",
      "2026-12-07",
    );
    expect(openOnly.winRateBasisPoints).toBeNull();
  });

  it("does not count breakeven trades as wins", () => {
    const breakeven = trade({
      fee: { amount: 20, currency: "IRT" },
      exitPricePerUnit: { amount: 120, currency: "IRT" },
    });
    const summary = getPortfolioSummary([breakeven], "all", "2026-12-07");
    expect(summary.realizedProfitLoss.amount).toBe(0);
    expect(summary.winningTrades).toBe(0);
    expect(summary.winRateBasisPoints).toBe(0n);
  });

  it("filters the partial-period trade list using an explicit today date", () => {
    const trades = [
      trade({ id: "old", date: "2026-05-01" }),
      trade({ id: "new", date: "2026-11-20" }),
    ];
    const summary = getPortfolioSummary(trades, "1m", "2026-12-07");
    expect(summary.recentTrades.map((item) => item.id)).toEqual(["new"]);
    expect(summary.closedTrades).toBe(1);
  });

  it("derives a stable one-point chart for a single trade", () => {
    const summary = getPortfolioSummary([trade()], "all", "2026-12-07");
    expect(summary.chart).toEqual([{ date: "2026-12-01", value: 10 }]);
  });
});
