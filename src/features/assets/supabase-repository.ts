import "server-only";

import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";
import type { Asset, AssetCategory } from "./types";
import type {
  AddAssetValuationInput,
  AssetMarketLinks,
  AssetsRepository,
  CreateAssetInput,
  UpdateAssetDetailsInput,
} from "./repository";

const uuid = z.string().uuid();
const minorText = z
  .string()
  .max(38)
  .regex(/^(0|[1-9][0-9]*)$/)
  .refine((text) => BigInt(text) < 10n ** 38n);
const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(isIsoDate);
const valuationSchema = z.object({
  valuation_id: uuid,
  value_amount_minor: minorText,
  currency_code: z.literal("IRT"),
  valued_on: isoDate,
  note: z.string().nullable(),
  status: z.enum(["active", "void"]),
  voided_at: z.string().nullable(),
  void_reason: z.string().nullable(),
  creation_order: minorText,
  created_at: z.string(),
});
export const assetRowSchema = z.object({
  asset_id: uuid,
  name: z.string(),
  category: z.enum(["crypto", "investment", "gold_fx", "other"]),
  quantity: z.string().nullable(),
  unit: z.string().nullable(),
  currency_code: z.literal("IRT"),
  cost_basis_amount_minor: minorText,
  opened_on: isoDate.nullable(),
  note: z.string().nullable(),
  is_archived: z.boolean(),
  archived_at: z.string().nullable(),
  archive_reason: z.string().nullable(),
  latest_value_amount_minor: minorText.nullable(),
  latest_valued_on: isoDate.nullable(),
  latest_valuation_id: uuid.nullable(),
  valuations: z.array(valuationSchema),
  created_at: z.string(),
  updated_at: z.string(),
});
const accountBalanceSchema = z.array(
  z.object({
    account_id: uuid,
    currency_code: z.enum(["IRT", "USD", "EUR", "AED", "USDT", "BTC", "ETH"]),
    balance_minor: z.string().regex(/^-?(0|[1-9][0-9]*)$/),
  }),
);
const uuidResult = uuid;

function displayAmount(text: string) {
  const amount = BigInt(text);
  if (amount > BigInt(Number.MAX_SAFE_INTEGER))
    throw new Error("مبلغ دارایی از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
  return Number(amount);
}

export function mapAssetRpcRow(row: z.infer<typeof assetRowSchema>): Asset {
  const current = row.latest_value_amount_minor ?? "0";
  return {
    id: row.asset_id,
    name: row.name,
    category: row.category as AssetCategory,
    ...(row.quantity
      ? {
          quantityLabel: `${row.quantity}${row.unit ? ` ${row.unit}` : ""}`,
          quantityDecimal: row.quantity,
        }
      : {}),
    ...(row.unit ? { unit: row.unit } : {}),
    note: row.note,
    openedOn: row.opened_on,
    value: { amount: displayAmount(current), currency: "IRT" },
    costBasis: {
      amount: displayAmount(row.cost_basis_amount_minor),
      currency: "IRT",
    },
    history: row.valuations
      .filter((item) => item.status === "active")
      .map((item) => ({
        date: item.valued_on,
        value: {
          amount: displayAmount(item.value_amount_minor),
          currency: "IRT" as const,
        },
      }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  };
}

async function ownerClient() {
  const supabase = await createSupabaseServerClient();
  if (!supabase) throw new Error("پیکربندی Supabase کامل نیست.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("UNAUTHORIZED");
  return supabase;
}

export class SupabaseAssetsRepository implements AssetsRepository {
  async list(today = getTodayIso()) {
    const supabase = await ownerClient();
    const [
      { data: assetData, error: assetError },
      { data: balanceData, error: balanceError },
    ] = await Promise.all([
      supabase.rpc("get_assets", { p_include_archived: false }),
      supabase.rpc("get_account_balances"),
    ]);
    if (assetError) throw assetError;
    if (balanceError) throw balanceError;
    const assets = z.array(assetRowSchema).parse(assetData).map(mapAssetRpcRow);
    const balances = accountBalanceSchema.parse(balanceData);
    const cashMinor = balances
      .filter((row) => row.currency_code === "IRT")
      .reduce((total, row) => total + BigInt(row.balance_minor), 0n);
    if (
      cashMinor > BigInt(Number.MAX_SAFE_INTEGER) ||
      cashMinor < BigInt(Number.MIN_SAFE_INTEGER)
    )
      throw new Error(
        "موجودی حساب‌ها از محدودهٔ نمایش دقیق این نسخه بیشتر است.",
      );
    assets.push({
      id: "account-ledger-cash",
      name: "موجودی حساب‌های تومانی",
      category: "cash",
      value: { amount: Number(cashMinor), currency: "IRT" },
      costBasis: { amount: Number(cashMinor), currency: "IRT" },
      history: [
        { date: today, value: { amount: Number(cashMinor), currency: "IRT" } },
      ],
    });
    return assets;
  }

  async marketLinks(): Promise<AssetMarketLinks> {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("get_asset_market_symbols");
    if (error) {
      if ((error as { code?: string }).code === "PGRST202")
        return { available: false, symbols: {} };
      throw error;
    }
    const rows = z
      .array(z.object({ asset_id: uuid, market_symbol: z.string().nullable() }))
      .parse(data ?? []);
    return {
      available: true,
      symbols: Object.fromEntries(
        rows.map((row) => [row.asset_id, row.market_symbol]),
      ),
    };
  }

  async setMarketSymbol(
    assetId: string,
    marketSymbol: string | null,
    currencyCode: string,
  ) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("set_asset_market_symbol", {
      p_asset_id: assetId,
      p_market_symbol: marketSymbol,
      p_currency_code: currencyCode,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async addValuation(input: AddAssetValuationInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("add_asset_valuation", {
      p_asset_id: input.assetId,
      p_value_amount_minor: input.amountMinor,
      p_valued_on: input.valuedOn,
      p_note: input.note,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async create(input: CreateAssetInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("create_asset", {
      p_name: input.name,
      p_category: input.category,
      p_quantity: input.quantity ?? null,
      p_unit: input.unit ?? null,
      p_cost_basis_minor: input.costBasisMinor,
      p_opened_on: null,
      p_note: input.note ?? null,
      p_initial_value_minor: input.amountMinor,
      p_valued_on: input.valuedOn,
      p_idempotency_key: input.idempotencyKey,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async updateDetails(input: UpdateAssetDetailsInput) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("update_asset_details", {
      p_asset_id: input.assetId,
      p_name: input.name,
      p_category: input.category,
      p_quantity: input.quantity ?? null,
      p_unit: input.unit ?? null,
      p_cost_basis_minor: input.costBasisMinor,
      p_opened_on: input.openedOn ?? null,
      p_note: input.note ?? null,
    });
    if (error) throw error;
    return uuidResult.parse(data);
  }

  async archive(assetId: string, reason: string) {
    const supabase = await ownerClient();
    const { data, error } = await supabase.rpc("archive_asset", {
      p_asset_id: assetId,
      p_archive_reason: reason,
    });
    if (error) throw error;
    return z.string().datetime().parse(data);
  }
}
