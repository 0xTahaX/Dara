import { MOCK_TRADES } from "./mock-data";
import type { Trade } from "./types";

export type CreatePortfolioTradeInput = {
  symbol: string;
  name: string;
  side: "buy" | "sell";
  quantityMilliunits: string;
  priceMinor: string;
  feeMinor: string;
  date: string;
  idempotencyKey: string;
};
export type SaveJournalInput = {
  tradeId: string;
  date: string;
  strategy: string;
  mentalState: string;
  thesis: string;
  notes: string;
};

export interface PortfolioRepository {
  listTrades(): Promise<Trade[]>;
  create(input: CreatePortfolioTradeInput): Promise<string>;
  saveJournal(input: SaveJournalInput): Promise<string>;
  close(id: string, exitPriceMinor: string): Promise<string>;
  void(id: string, reason: string): Promise<string>;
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
  async create(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async saveJournal(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async close(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
  async void(): Promise<string> {
    throw new Error("نمونه‌ها قابل ویرایش نیستند.");
  }
}

export const portfolioRepository: PortfolioRepository =
  new MockPortfolioRepository();
