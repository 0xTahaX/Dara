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
  marketSymbol?: string | null;
  markPricePerUnit?: Money;
  markPriceOn?: string | null;
  markPriceSource?: string | null;
  markPriceFetchedAt?: string | null;
  journal?: {
    journal_id: string;
    entry_date: string;
    strategy: string | null;
    mental_state: string | null;
    thesis: string | null;
    notes: string | null;
    created_at: string;
    updated_at: string;
  };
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
  returnBasisPoints: bigint | null;
  winningTrades: number;
  closedTrades: number;
  winRateBasisPoints: bigint | null;
  positions: PortfolioPosition[];
  chart: Array<{ date: string; value: number }>;
  recentTrades: Trade[];
};
