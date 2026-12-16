import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  assetRowSchema,
  mapAssetRpcRow,
} from "@/features/assets/supabase-repository";

const id = "11111111-1111-4111-8111-111111111111";
const valuationId = "22222222-2222-4222-8222-222222222222";
const row = {
  asset_id: id,
  name: "طلای پس‌اندازی",
  category: "gold_fx",
  quantity: "0.4",
  unit: "گرم",
  currency_code: "IRT",
  cost_basis_amount_minor: "8500000",
  opened_on: "2026-01-01",
  note: null,
  is_archived: false,
  archived_at: null,
  archive_reason: null,
  latest_value_amount_minor: "9200000",
  latest_valued_on: "2026-12-01",
  latest_valuation_id: valuationId,
  valuations: [
    {
      valuation_id: valuationId,
      value_amount_minor: "9200000",
      currency_code: "IRT",
      valued_on: "2026-12-01",
      note: null,
      status: "active",
      voided_at: null,
      void_reason: null,
      creation_order: "1",
      created_at: "2026-12-01T10:00:00Z",
    },
  ],
  created_at: "2026-01-01T10:00:00Z",
  updated_at: "2026-12-01T10:00:00Z",
};

describe("assets RPC contract", () => {
  it("maps validated assets and valuation history to integer-minor-unit view data", () => {
    expect(mapAssetRpcRow(assetRowSchema.parse(row))).toMatchObject({
      id,
      category: "gold_fx",
      quantityLabel: "0.4 گرم",
      value: { amount: 9_200_000, currency: "IRT" },
      costBasis: { amount: 8_500_000, currency: "IRT" },
      history: [
        { date: "2026-12-01", value: { amount: 9_200_000, currency: "IRT" } },
      ],
    });
  });

  it("rejects cash as a persisted asset category and malformed money/date values", () => {
    expect(() => assetRowSchema.parse({ ...row, category: "cash" })).toThrow();
    expect(() =>
      assetRowSchema.parse({ ...row, cost_basis_amount_minor: 12 }),
    ).toThrow();
    expect(() =>
      assetRowSchema.parse({ ...row, opened_on: "2026-02-30" }),
    ).toThrow();
  });

  it("filters void valuation rows and fails closed on amounts beyond exact display range", () => {
    const parsed = assetRowSchema.parse({
      ...row,
      valuations: [
        {
          ...row.valuations[0],
          status: "void",
          voided_at: "2026-12-02T00:00:00Z",
          void_reason: "اشتباه",
        },
      ],
    });
    expect(mapAssetRpcRow(parsed).history).toEqual([]);
    expect(() =>
      mapAssetRpcRow(
        assetRowSchema.parse({
          ...row,
          latest_value_amount_minor: "9007199254740992",
        }),
      ),
    ).toThrow("نمایش دقیق");
  });
});
