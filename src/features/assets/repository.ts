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
};

export interface AssetsRepository {
  list(today?: string): Promise<Asset[]>;
  create(input: CreateAssetInput): Promise<string>;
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

  async create(input: CreateAssetInput): Promise<string> {
    void input;
    throw new Error("ذخیرهٔ دارایی فقط با اتصال Supabase فعال است.");
  }
}

export const assetsRepository: AssetsRepository = new MockAssetsRepository();
