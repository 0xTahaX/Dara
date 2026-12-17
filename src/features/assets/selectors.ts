import { basisPointsToNumberForDisplay, unwrapOrThrow } from "@/lib/money";
import type { CurrencyCode } from "@/lib/money";
import {
  toDomainMoney,
  toLegacyMoney,
} from "@/features/shared/domain-money-adapter";
import type {
  Asset,
  AssetCategory,
  AssetDistributionGroup,
  AssetGrowth,
  AssetPeriod,
  AssetSummary,
} from "./types";
import * as domain from "./domain";

const categories: readonly AssetCategory[] = [
  "cash",
  "crypto",
  "investment",
  "gold_fx",
  "other",
];
const distributionCategories: readonly AssetDistributionGroup[] = [
  "cash",
  "crypto",
  "investment",
  "other",
];

function toDomainAsset(asset: Asset): domain.Asset {
  return {
    id: asset.id,
    name: asset.name,
    category: asset.category,
    value: toDomainMoney(asset.value),
    costBasis: toDomainMoney(asset.costBasis),
    history: asset.history.map((point) => ({
      date: point.date.slice(0, 10),
      value: toDomainMoney(point.value),
    })),
  };
}

function percentNumber(bp: bigint): number {
  return unwrapOrThrow(basisPointsToNumberForDisplay(bp));
}

export function getAssetSummary(assets: readonly Asset[]): AssetSummary {
  const summaries = unwrapOrThrow(
    domain.getAssetSummary(assets.map(toDomainAsset)),
  );
  if (summaries.some((item) => item.currency !== "IRT"))
    throw new TypeError(
      "Legacy asset UI supports IRT only; use grouped domain summaries.",
    );
  const summary = summaries.find((item) => item.currency === "IRT");
  if (!summary) {
    const zero = { amount: 0, currency: "IRT" as const };
    return {
      total: zero,
      categoryTotals: Object.fromEntries(
        categories.map((category) => [category, zero]),
      ) as Record<AssetCategory, typeof zero>,
      categoryShares: Object.fromEntries(
        categories.map((category) => [category, 0]),
      ) as Record<AssetCategory, number>,
      categorySharesBp: Object.fromEntries(
        categories.map((category) => [category, 0n]),
      ) as Record<AssetCategory, bigint>,
      distribution: distributionCategories.map((category) => ({
        category,
        value: zero,
        percentage: 0,
        percentageBasisPoints: 0n,
      })),
      growth: [],
      bestPerformer: undefined,
    };
  }
  const growth: AssetGrowth[] = summary.growth.map((item) => ({
    asset: assets.find((asset) => asset.id === item.asset.id)!,
    growth: toLegacyMoney(item.growth),
    growthBasisPoints:
      item.growthBasisPoints === null ? undefined : item.growthBasisPoints,
  }));
  const bestPerformer = growth.find(
    (item) => item.asset.id === summary.bestPerformer?.asset.id,
  );
  return {
    total: toLegacyMoney(summary.total),
    categoryTotals: Object.fromEntries(
      categories.map((category) => [
        category,
        toLegacyMoney(summary.categoryTotals[category]),
      ]),
    ) as Record<AssetCategory, AssetSummary["total"]>,
    categoryShares: Object.fromEntries(
      categories.map((category) => [
        category,
        percentNumber(summary.categorySharesBp[category]),
      ]),
    ) as Record<AssetCategory, number>,
    categorySharesBp: summary.categorySharesBp,
    distribution: summary.distribution.map((item) => ({
      category: item.category,
      value: toLegacyMoney(item.value),
      percentage: percentNumber(item.percentageBp),
      percentageBasisPoints: item.percentageBp,
    })),
    growth,
    bestPerformer,
  };
}

export function getAssetValueHistory(
  assets: readonly Asset[],
  period: AssetPeriod,
  today: string,
) {
  const history = unwrapOrThrow(
    domain.getAssetValueHistory(assets.map(toDomainAsset), period, today),
  );
  return history.map((point) => {
    const irt = point.values.find((value) => value.currency === "IRT");
    if (point.values.some((value) => value.currency !== "IRT"))
      throw new TypeError("Legacy asset history supports IRT only.");
    return {
      date: point.date,
      value: irt ? toLegacyMoney(irt) : { amount: 0, currency: "IRT" as const },
    };
  });
}

export type { CurrencyCode };
