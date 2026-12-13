import type { Money } from "@/features/shared/types";

export type TradeSide = "buy" | "sell";
export type TradeStatus = "open" | "closed";
export type PortfolioPeriod = "1m" | "3m" | "6m" | "all";

export type Trade = {
  id: string;
  symbol: string;
  name: string;
  side: TradeSide;
  /** Quantity is stored as thousandths of one unit to avoid fractional math. */
  quantity: number;
  pricePerUnit: Money;
  fee: Money;
  date: string;
  status: TradeStatus;
  exitPricePerUnit?: Money;
};

export type PortfolioPosition = {
  symbol: string;
  name: string;
  openValue: Money;
  realizedProfitLoss: Money;
  sparkline: number[];
};

export type PortfolioSummary = {
  portfolioValue: Money;
  openPositionsValue: Money;
  realizedProfitLoss: Money;
  realizedCostBasis: Money;
  returnBasisPoints: number | null;
  winningTrades: number;
  closedTrades: number;
  winRateBasisPoints: number | null;
  positions: PortfolioPosition[];
  chart: Array<{ date: string; value: number }>;
  recentTrades: Trade[];
};
