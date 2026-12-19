import { accountsRepository } from "@/features/accounts/repository";
import { getTotalBalance } from "@/features/accounts/selectors";
import { transactionsRepository } from "@/features/transactions/repository";
import { makeCashAsset, MOCK_NON_CASH_ASSETS } from "./mock-data";
import type { Asset } from "./types";

export type CreateAssetInput = {
  name: string;
  category: Exclude<Asset["category"], "cash">;
  amountMinor: string;
  costBasisMinor: string;
  valuedOn: string;
  idempotencyKey: string;
  quantity?: string;
  unit?: string;
  note?: string;
};
export type UpdateAssetDetailsInput = {
  assetId: string;
  name: string;
  category: Exclude<Asset["category"], "cash">;
  quantity?: string;
  unit?: string;
  costBasisMinor: string;
  openedOn?: string | null;
  note?: string | null;
};
export type AssetMarketLinks = {
  available: boolean;
  symbols: Record<string, string | null>;
};
export type AddAssetValuationInput = {
  assetId: string;
  amountMinor: string;
  valuedOn: string;
  note: string;
  idempotencyKey: string;
};

export interface AssetsRepository {
  list(today?: string): Promise<Asset[]>;
  marketLinks(): Promise<AssetMarketLinks>;
  setMarketSymbol(
    assetId: string,
    marketSymbol: string | null,
    currencyCode: string,
  ): Promise<string>;
  addValuation(input: AddAssetValuationInput): Promise<string>;
  create(input: CreateAssetInput): Promise<string>;
  updateDetails(input: UpdateAssetDetailsInput): Promise<string>;
  archive(assetId: string, reason: string): Promise<string>;
}

// Reconciles the cash asset from the account ledger, the single source of truth.
export class MockAssetsRepository implements AssetsRepository {
  async list(today?: string) {
    void today;
    const [accounts, transactions] = await Promise.all([
      accountsRepository.list(),
      transactionsRepository.list(),
    ]);
    const cash = getTotalBalance(accounts, transactions);
    return [
      makeCashAsset(cash.amount),
      ...MOCK_NON_CASH_ASSETS.map((asset) => ({
        ...asset,
        value: { ...asset.value },
        costBasis: { ...asset.costBasis },
        history: asset.history.map((point) => ({
          ...point,
          value: { ...point.value },
        })),
      })),
    ];
  }

  async marketLinks(): Promise<AssetMarketLinks> {
    return { available: false, symbols: {} };
  }

  async setMarketSymbol(
    assetId: string,
    marketSymbol: string | null,
    currencyCode: string,
  ): Promise<string> {
    void assetId;
    void marketSymbol;
    void currencyCode;
    throw new Error("نماد بازار فقط با اتصال پایگاه داده فعال است.");
  }

  async addValuation(input: AddAssetValuationInput): Promise<string> {
    void input;
    throw new Error("ثبت ارزش فقط با اتصال پایگاه داده فعال است.");
  }

  async create(input: CreateAssetInput): Promise<string> {
    void input;
    throw new Error("ذخیرهٔ دارایی فقط با اتصال Supabase فعال است.");
  }

  async updateDetails(input: UpdateAssetDetailsInput): Promise<string> {
    void input;
    throw new Error("ویرایش دارایی فقط با اتصال Supabase فعال است.");
  }

  async archive(assetId: string, reason: string): Promise<string> {
    void assetId;
    void reason;
    throw new Error("بایگانی دارایی فقط با اتصال Supabase فعال است.");
  }
}

export const assetsRepository: AssetsRepository = new MockAssetsRepository();
