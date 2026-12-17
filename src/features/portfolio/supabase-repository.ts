import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/format/jalali-date";
import type { Trade } from "./types";
import type {
  PortfolioRepository,
  CreatePortfolioTradeInput,
  SaveJournalInput,
  PortfolioMarketData,
  SetTradeMarkInput,
  SetTradeMarketSymbolInput,
} from "./repository";

const uuid = z.string().uuid();
const minor = z
  .string()
  .max(38)
  .regex(/^(0|[1-9][0-9]*)$/);
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isIsoDate);
const journalSchema = z.object({
  journal_id: uuid,
  entry_date: isoDate,
  strategy: z.string().nullable(),
  mental_state: z.string().nullable(),
  thesis: z.string().nullable(),
  notes: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
const portfolioMarketRowSchema = z.object({
  trade_id: uuid,
  market_symbol: z.string().nullable(),
  trade_status: z.enum(["open", "closed"]),
  mark_price_per_unit_minor: minor.nullable(),
  mark_price_on: isoDate.nullable(),
  mark_price_source: z.string().nullable(),
  mark_price_fetched_at: z.string().nullable(),
});
export const portfolioRowSchema = z.object({
  trade_id: uuid,
  symbol: z.string(),
  name: z.string(),
  side: z.enum(["buy", "sell"]),
  quantity: z.string().regex(/^(0|[1-9][0-9]*)(\.[0-9]{1,3})?$/),
  price_per_unit_minor: minor,
  fee_minor: minor,
  currency_code: z.literal("IRT"),
  trade_date: isoDate,
  trade_status: z.enum(["open", "closed"]),
  exit_price_per_unit_minor: minor.nullable(),
  voided_at: z.string().nullable(),
  void_reason: z.string().nullable(),
  journal: journalSchema.nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});

function displayAmount(value: string) {
  const amount = BigInt(value);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("مبلغ معامله از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
  return Number(amount);
}
function quantityMilliunits(value: string) {
  const [whole, fraction = ""] = value.split(".");
  const result = BigInt(whole) * 1000n + BigInt(fraction.padEnd(3, "0"));
  if (result > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("مقدار معامله از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
  return Number(result);
}
export function mapPortfolioRow(
  row: z.infer<typeof portfolioRowSchema>,
): Trade {
  const closed = row.trade_status === "closed";
  return {
    id: row.trade_id,
    symbol: row.symbol,
    name: row.name,
    side: row.side,
    quantity: quantityMilliunits(row.quantity),
    pricePerUnit: {
      amount: displayAmount(row.price_per_unit_minor),
      currency: "IRT",
    },
    fee: { amount: displayAmount(row.fee_minor), currency: "IRT" },
    date: row.trade_date,
    status: row.trade_status,
    ...(closed && row.exit_price_per_unit_minor
      ? {
          exitPricePerUnit: {
            amount: displayAmount(row.exit_price_per_unit_minor),
            currency: "IRT",
          },
        }
      : {}),
    ...(row.journal ? { journal: row.journal } : {}),
  };
}

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return supabase;
}
export class SupabasePortfolioRepository implements PortfolioRepository {
  async listTrades() {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_portfolio_trades", {
      p_include_voided: false,
    });
    if (error) throw error;
    return z
      .array(portfolioRowSchema)
      .parse(data ?? [])
      .map(mapPortfolioRow);
  }
  async marketData(): Promise<PortfolioMarketData> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_portfolio_market_data");
    if (error) {
      if ((error as { code?: string }).code === "PGRST202")
        return { available: false, byTradeId: {} };
      throw error;
    }
    const rows = z.array(portfolioMarketRowSchema).parse(data ?? []);
    return {
      available: true,
      byTradeId: Object.fromEntries(
        rows.map((row) => [
          row.trade_id,
          {
            marketSymbol: row.market_symbol,
            markPricePerUnitMinor: row.mark_price_per_unit_minor,
            markPriceOn: row.mark_price_on,
            markPriceSource: row.mark_price_source,
            markPriceFetchedAt: row.mark_price_fetched_at,
          },
        ]),
      ),
    };
  }
  async setMarketSymbol(input: SetTradeMarketSymbolInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc(
      "set_portfolio_trade_market_symbol",
      {
        p_trade_id: input.tradeId,
        p_market_symbol: input.marketSymbol,
        p_currency_code: input.currencyCode,
      },
    );
    if (error) throw error;
    return uuid.parse(data);
  }
  async setMarkPrice(input: SetTradeMarkInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc(
      "set_portfolio_trade_mark_price",
      {
        p_trade_id: input.tradeId,
        p_currency_code: input.currencyCode,
        p_mark_price_per_unit_minor: input.markPriceMinor,
        p_mark_price_on: input.markPriceOn,
        p_mark_price_source: input.source,
        p_mark_price_fetched_at: input.fetchedAt,
      },
    );
    if (error) throw error;
    return uuid.parse(data);
  }
  async create(input: CreatePortfolioTradeInput) {
    const supabase = await ownerClient();
    const milli = BigInt(input.quantityMilliunits);
    const fraction = String(milli % 1000n)
      .padStart(3, "0")
      .replace(/0+$/, "");
    const quantity = `${milli / 1000n}${fraction ? `.${fraction}` : ""}`;
    const { data, error } = await supabase.rpc("create_portfolio_trade", {
      p_symbol: input.symbol,
      p_name: input.name,
      p_side: input.side,
      p_quantity: quantity,
      p_price_per_unit_minor: input.priceMinor,
      p_fee_minor: input.feeMinor,
      p_currency_code: "IRT",
      p_trade_date: input.date,
      p_trade_status: "open",
      p_exit_price_per_unit_minor: null,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    return uuid.parse(data);
  }
  async saveJournal(input: SaveJournalInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("save_trading_journal_entry", {
      p_trade_id: input.tradeId,
      p_entry_date: input.date,
      p_strategy: input.strategy || null,
      p_mental_state: input.mentalState || null,
      p_thesis: input.thesis || null,
      p_notes: input.notes || null,
    });
    if (error) throw error;
    return uuid.parse(data);
  }
  async close(id: string, exitPriceMinor: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("close_portfolio_trade", {
      p_trade_id: id,
      p_exit_price_per_unit_minor: exitPriceMinor,
    });
    if (error) throw error;
    return uuid.parse(data);
  }
  async void(id: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("void_portfolio_trade", {
      p_trade_id: id,
      p_void_reason: reason,
    });
    if (error) throw error;
    return uuid.parse(data);
  }
}
