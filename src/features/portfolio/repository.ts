import { MOCK_TRADES } from "./mock-data";
import type { Trade } from "./types";

export interface PortfolioRepository {
  listTrades(): Promise<Trade[]>;
}

// Supplies cloned sample trades through a future-swappable repository boundary.
export class MockPortfolioRepository implements PortfolioRepository {
  async listTrades() {
    return MOCK_TRADES.map((trade) => ({
      ...trade,
      pricePerUnit: { ...trade.pricePerUnit },
      fee: { ...trade.fee },
      exitPricePerUnit: trade.exitPricePerUnit
        ? { ...trade.exitPricePerUnit }
        : undefined,
    }));
  }
}

export const portfolioRepository: PortfolioRepository =
  new MockPortfolioRepository();
