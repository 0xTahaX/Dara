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
export type PortfolioMarketData = {
  available: boolean;
  byTradeId: Record<
    string,
    {
      marketSymbol: string | null;
      markPricePerUnitMinor: string | null;
      markPriceOn: string | null;
      markPriceSource: string | null;
      markPriceFetchedAt: string | null;
    }
  >;
};
export type SetTradeMarketSymbolInput = {
  tradeId: string;
  marketSymbol: string | null;
  currencyCode: string;
};
export type SetTradeMarkInput = {
  tradeId: string;
  currencyCode: string;
  markPriceMinor: string | null;
  markPriceOn: string | null;
  source: string | null;
  fetchedAt: string | null;
};

export function applyPortfolioMarketData(
  trades: Trade[],
  data: PortfolioMarketData,
): Trade[] {
  return trades.map((trade) => {
    const linked = data.byTradeId[trade.id];
    if (!linked) return { ...trade, marketSymbol: null };
    const amount =
      linked.markPricePerUnitMinor === null
        ? null
        : BigInt(linked.markPricePerUnitMinor);
    if (amount !== null && amount > BigInt(Number.MAX_SAFE_INTEGER))
      throw new Error("قیمت بازار از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
    return {
      ...trade,
      marketSymbol: linked.marketSymbol,
      ...(amount !== null
        ? {
            markPricePerUnit: {
              amount: Number(amount),
              currency: "IRT" as const,
            },
          }
        : {}),
      markPriceOn: linked.markPriceOn,
      markPriceSource: linked.markPriceSource,
      markPriceFetchedAt: linked.markPriceFetchedAt,
    };
  });
}

export interface PortfolioRepository {
  listTrades(): Promise<Trade[]>;
  marketData(): Promise<PortfolioMarketData>;
  setMarketSymbol(input: SetTradeMarketSymbolInput): Promise<string>;
  setMarkPrice(input: SetTradeMarkInput): Promise<string>;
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
  async marketData(): Promise<PortfolioMarketData> {
    return { available: false, byTradeId: {} };
  }
  async setMarketSymbol(input: SetTradeMarketSymbolInput): Promise<string> {
    void input;
    throw new Error("نماد بازار فقط با اتصال پایگاه داده فعال است.");
  }
  async setMarkPrice(input: SetTradeMarkInput): Promise<string> {
    void input;
    throw new Error("ثبت قیمت بازار فقط با اتصال پایگاه داده فعال است.");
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
