import type { Money } from "@/features/shared/types";

export type AssetCategory =
  "cash" | "crypto" | "investment" | "gold_fx" | "other";
export type AssetPeriod = "1m" | "3m" | "1y" | "all";

export type AssetHistoryPoint = {
  date: string;
  value: Money;
};

export type Asset = {
  id: string;
  name: string;
  category: AssetCategory;
  quantityLabel?: string;
  quantityDecimal?: string;
  unit?: string;
  note?: string | null;
  openedOn?: string | null;
  marketSymbol?: string | null;
  value: Money;
  costBasis: Money;
  history: AssetHistoryPoint[];
};

export type AssetDistributionGroup = "cash" | "crypto" | "investment" | "other";

export type AssetGrowth = {
  asset: Asset;
  growth: Money;
  growthBasisPoints?: bigint;
};

export type AssetSummary = {
  total: Money;
  categoryTotals: Record<AssetCategory, Money>;
  categoryShares: Record<AssetCategory, number>;
  categorySharesBp: Record<AssetCategory, bigint>;
  distribution: Array<{
    category: AssetDistributionGroup;
    value: Money;
    percentage: number;
    percentageBasisPoints: bigint;
  }>;
  growth: AssetGrowth[];
  bestPerformer?: AssetGrowth;
};
