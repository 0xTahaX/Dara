import { accountsRepository } from "@/features/accounts/repository";
import { getTotalBalance } from "@/features/accounts/selectors";
import { transactionsRepository } from "@/features/transactions/repository";
import { makeCashAsset, MOCK_NON_CASH_ASSETS } from "./mock-data";
import type { Asset } from "./types";

export interface AssetsRepository {
  list(): Promise<Asset[]>;
}

// Reconciles the cash asset from the account ledger, the single source of truth.
export class MockAssetsRepository implements AssetsRepository {
  async list() {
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
}

export const assetsRepository: AssetsRepository = new MockAssetsRepository();
