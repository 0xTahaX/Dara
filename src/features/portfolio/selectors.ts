import {
  basisPointsToNumberForDisplay,
  fromInteger,
  toNumberForDisplay,
  unwrapOrThrow,
} from "@/lib/money";
import type { Money } from "@/features/shared/types";
import { toLegacyMoney } from "@/features/shared/domain-money-adapter";
import * as domain from "./domain";
import type {
  PortfolioPeriod,
  PortfolioPosition,
  PortfolioSummary,
  Trade,
} from "./types";

function quantityToDecimal(quantity: number): string {
  if (!Number.isSafeInteger(quantity) || quantity < 0)
    throw new RangeError(
      "Trade quantity must be non-negative safe integer milliunits.",
    );
  const raw = BigInt(quantity);
  const whole = raw / 1_000n;
  const fraction = String(raw % 1_000n)
    .padStart(3, "0")
    .replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : String(whole);
}

function toDomainTrade(trade: Trade): domain.Trade {
  return {
    id: trade.id,
    symbol: trade.symbol,
    name: trade.name,
    side: trade.side,
    quantity: quantityToDecimal(trade.quantity),
    pricePerUnit: fromInteger(
      trade.pricePerUnit.amount,
      trade.pricePerUnit.currency,
    ),
    fee: fromInteger(trade.fee.amount, trade.fee.currency),
    date: trade.date.slice(0, 10),
    status: trade.status,
    ...(trade.exitPricePerUnit
      ? {
          exitPricePerUnit: fromInteger(
            trade.exitPricePerUnit.amount,
            trade.exitPricePerUnit.currency,
          ),
        }
      : {}),
    ...(trade.markPricePerUnit
      ? {
          markPricePerUnit: fromInteger(
            trade.markPricePerUnit.amount,
            trade.markPricePerUnit.currency,
          ),
        }
      : {}),
  };
}

function money(value: domain.PortfolioSummary["portfolioValue"]): Money {
  return toLegacyMoney(value);
}

function amount(value: domain.PortfolioSummary["portfolioValue"]): number {
  return unwrapOrThrow(toNumberForDisplay(value));
}

export function getTradeNotional(trade: Trade): Money {
  return money(unwrapOrThrow(domain.tradeNotional(toDomainTrade(trade))));
}

export function getTradeProfitLoss(trade: Trade): Money {
  return money(unwrapOrThrow(domain.tradeProfitLoss(toDomainTrade(trade))));
}

export function getPortfolioDistribution(summary: PortfolioSummary) {
  const positions: PortfolioPosition[] = summary.positions;
  const coreSummary: domain.PortfolioSummary = {
    portfolioValue: fromInteger(
      summary.portfolioValue.amount,
      summary.portfolioValue.currency,
    ),
    openPositionsValue: fromInteger(
      summary.openPositionsValue.amount,
      summary.openPositionsValue.currency,
    ),
    realizedProfitLoss: fromInteger(
      summary.realizedProfitLoss.amount,
      summary.realizedProfitLoss.currency,
    ),
    realizedCostBasis: fromInteger(
      summary.realizedCostBasis.amount,
      summary.realizedCostBasis.currency,
    ),
    returnBasisPoints: summary.returnBasisPoints,
    winningTrades: BigInt(summary.winningTrades),
    closedTrades: BigInt(summary.closedTrades),
    winRateBasisPoints: summary.winRateBasisPoints,
    positions: positions.map((position) => ({
      symbol: position.symbol,
      name: position.name,
      openValue: fromInteger(
        position.openValue.amount,
        position.openValue.currency,
      ),
      realizedProfitLoss: fromInteger(
        position.realizedProfitLoss.amount,
        position.realizedProfitLoss.currency,
      ),
      sparkline: position.sparkline.map((value) => fromInteger(value, "IRT")),
    })),
    chart: [],
    recentTrades: [],
  };
  const distribution = unwrapOrThrow(
    domain.portfolioDistribution(coreSummary),
  ).map((item) => ({
    symbol: item.symbol,
    name: item.name,
    value: toLegacyMoney(item.value),
    percentage: unwrapOrThrow(basisPointsToNumberForDisplay(item.percentageBp)),
    percentageBasisPoints: item.percentageBp,
  }));
  const openPositions = positions.filter(
    (position) => position.openValue.amount > 0,
  );
  const totalOpen = openPositions.reduce(
    (total, position) => total + BigInt(position.openValue.amount),
    0n,
  );
  const oldLegendPriority = new Map(
    openPositions.map((position, index) => [
      position.symbol,
      {
        remainder:
          totalOpen === 0n
            ? 0n
            : (BigInt(position.openValue.amount) * 100n) % totalOpen,
        index,
      },
    ]),
  );
  // Preserve the old remainder-ranked legend order while shares use exact BPs.
  return distribution.sort((left, right) => {
    const a = oldLegendPriority.get(left.symbol)!;
    const b = oldLegendPriority.get(right.symbol)!;
    if (a.remainder === b.remainder) return a.index - b.index;
    return a.remainder > b.remainder ? -1 : 1;
  });
}

export function getPortfolioSummary(
  trades: readonly Trade[],
  period: PortfolioPeriod,
  today: string,
): PortfolioSummary {
  const result = unwrapOrThrow(
    domain.getPortfolioSummary(
      trades.map(toDomainTrade),
      period,
      today.slice(0, 10),
    ),
  );
  return {
    portfolioValue: toLegacyMoney(result.portfolioValue),
    openPositionsValue: toLegacyMoney(result.openPositionsValue),
    realizedProfitLoss: toLegacyMoney(result.realizedProfitLoss),
    realizedCostBasis: toLegacyMoney(result.realizedCostBasis),
    returnBasisPoints: result.returnBasisPoints,
    winningTrades: Number(result.winningTrades),
    closedTrades: Number(result.closedTrades),
    winRateBasisPoints: result.winRateBasisPoints,
    positions: result.positions.map((position) => ({
      symbol: position.symbol,
      name: position.name,
      openValue: toLegacyMoney(position.openValue),
      realizedProfitLoss: toLegacyMoney(position.realizedProfitLoss),
      sparkline: position.sparkline.map(amount),
    })),
    chart: result.chart.map((point) => ({
      date: point.date,
      value: amount(point.value),
    })),
    recentTrades: result.recentTrades
      .map((trade) => trades.find((item) => item.id === trade.id)!)
      .filter(Boolean),
  };
}
