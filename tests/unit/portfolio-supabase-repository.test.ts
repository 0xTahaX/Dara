import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  mapPortfolioRow,
  portfolioRowSchema,
} from "@/features/portfolio/supabase-repository";

const row = {
  trade_id: "7c70d303-4d65-495e-a9b0-9bf89079a84a",
  symbol: "BTC",
  name: "Bitcoin",
  side: "buy",
  quantity: "0.125",
  price_per_unit_minor: "3500000000",
  fee_minor: "12000",
  currency_code: "IRT",
  trade_date: "2026-12-07",
  trade_status: "closed",
  exit_price_per_unit_minor: "3700000000",
  voided_at: null,
  void_reason: null,
  journal: {
    journal_id: "d7df2e88-f3b1-4428-8f92-1a1ecdb6c283",
    entry_date: "2026-12-07",
    strategy: "breakout",
    mental_state: "calm",
    thesis: "Strong volume",
    notes: "Followed plan",
    created_at: "2026-12-07T10:00:00Z",
    updated_at: "2026-12-07T10:00:00Z",
  },
  created_at: "2026-12-07T10:00:00Z",
  updated_at: "2026-12-07T10:00:00Z",
};

describe("portfolio RPC row mapping", () => {
  it("maps quantity thousandths, money and the single journal record", () => {
    const trade = mapPortfolioRow(portfolioRowSchema.parse(row));
    expect(trade.quantity).toBe(125);
    expect(trade.pricePerUnit.amount).toBe(3_500_000_000);
    expect(trade.exitPricePerUnit?.amount).toBe(3_700_000_000);
    expect(trade.journal?.strategy).toBe("breakout");
  });
  it("rejects excess fractional precision and non-IRT rows", () => {
    expect(
      portfolioRowSchema.safeParse({ ...row, quantity: "0.0001" }).success,
    ).toBe(false);
    expect(
      portfolioRowSchema.safeParse({ ...row, currency_code: "USD" }).success,
    ).toBe(false);
  });
  it("fails closed when any persisted money exceeds exact UI integer range", () => {
    expect(() =>
      mapPortfolioRow(
        portfolioRowSchema.parse({
          ...row,
          price_per_unit_minor: "99999999999999999",
        }),
      ),
    ).toThrow("محدودهٔ نمایش دقیق");
  });
});
