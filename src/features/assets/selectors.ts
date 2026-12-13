import type { Money } from "@/features/shared/types";
import type {
  Asset,
  AssetCategory,
  AssetDistributionGroup,
  AssetGrowth,
  AssetPeriod,
  AssetSummary,
} from "./types";

const categories: AssetCategory[] = [
  "cash",
  "crypto",
  "investment",
  "gold_fx",
  "other",
];
const distributionCategories: AssetDistributionGroup[] = [
  "cash",
  "crypto",
  "investment",
  "other",
];

function checkedAmount(money: Money) {
  if (!Number.isSafeInteger(money.amount) || money.amount < 0) {
    throw new RangeError("Asset values must be non-negative safe integers.");
  }
}

function addInteger(left: number, right: number) {
  const total = left + right;
  if (!Number.isSafeInteger(total))
    throw new RangeError("Asset total exceeds the safe integer range.");
  return total;
}

function emptyCategoryTotals(): Record<AssetCategory, Money> {
  return Object.fromEntries(
    categories.map((category) => [category, { amount: 0, currency: "IRT" }]),
  ) as Record<AssetCategory, Money>;
}

// Allocates rounded whole percentages by largest remainder so they total 100.
function allocatePercentages<T extends string>(
  values: Record<T, number>,
  total: number,
) {
  const result = Object.fromEntries(
    Object.keys(values).map((key) => [key, 0]),
  ) as Record<T, number>;
  if (total <= 0) return result;
  const remainders = (Object.keys(values) as T[]).map((key) => {
    const numerator = BigInt(values[key]) * 100n;
    const divisor = BigInt(total);
    result[key] = Number(numerator / divisor);
    return { key, remainder: numerator % divisor };
  });
  const unallocated =
    100 -
    Object.values(result).reduce<number>(
      (sum, value) => sum + Number(value),
      0,
    );
  remainders.sort((left, right) =>
    left.remainder === right.remainder
      ? 0
      : left.remainder > right.remainder
        ? -1
        : 1,
  );
  for (let index = 0; index < unallocated; index += 1) {
    const item = remainders[index];
    if (item) result[item.key] += 1;
  }
  return result;
}

function percentageBasisPoints(value: number, total: number) {
  if (total <= 0) return 0;
  return Number((BigInt(value) * 10_000n) / BigInt(total));
}

function getGrowth(asset: Asset): AssetGrowth {
  checkedAmount(asset.value);
  checkedAmount(asset.costBasis);
  const growth = asset.value.amount - asset.costBasis.amount;
  return {
    asset,
    growth: { amount: growth, currency: asset.value.currency },
    growthBasisPoints:
      asset.costBasis.amount === 0
        ? undefined
        : Number((BigInt(growth) * 10_000n) / BigInt(asset.costBasis.amount)),
  };
}

// Aggregates asset values, distributes donut rounding, and derives best growth.
export function getAssetSummary(assets: readonly Asset[]): AssetSummary {
  const categoryTotals = emptyCategoryTotals();
  let total = 0;
  for (const asset of assets) {
    checkedAmount(asset.value);
    checkedAmount(asset.costBasis);
    if (asset.value.currency !== "IRT" || asset.costBasis.currency !== "IRT") {
      throw new Error("Asset totals require IRT values.");
    }
    total = addInteger(total, asset.value.amount);
    categoryTotals[asset.category].amount = addInteger(
      categoryTotals[asset.category].amount,
      asset.value.amount,
    );
  }

  const groupedValues: Record<AssetDistributionGroup, number> = {
    cash: categoryTotals.cash.amount,
    crypto: categoryTotals.crypto.amount,
    investment: categoryTotals.investment.amount,
    other: addInteger(
      categoryTotals.gold_fx.amount,
      categoryTotals.other.amount,
    ),
  };
  const allocated = allocatePercentages(groupedValues, total);
  const groupedTotals: Record<AssetDistributionGroup, number> = groupedValues;
  const categoryShares = Object.fromEntries(
    categories.map((category) => [
      category,
      percentageBasisPoints(categoryTotals[category].amount, total) / 100,
    ]),
  ) as Record<AssetCategory, number>;
  const growth = assets.map(getGrowth);
  const candidates = growth.filter((item) => item.asset.costBasis.amount > 0);
  let bestPerformer: AssetGrowth | undefined;
  for (const candidate of candidates) {
    if (!bestPerformer) {
      bestPerformer = candidate;
      continue;
    }
    const left =
      BigInt(candidate.asset.value.amount - candidate.asset.costBasis.amount) *
      BigInt(bestPerformer.asset.costBasis.amount);
    const right =
      BigInt(
        bestPerformer.asset.value.amount - bestPerformer.asset.costBasis.amount,
      ) * BigInt(candidate.asset.costBasis.amount);
    if (left > right) bestPerformer = candidate;
  }

  return {
    total: { amount: total, currency: "IRT" },
    categoryTotals,
    categoryShares,
    distribution: distributionCategories.map((category) => ({
      category,
      value: { amount: groupedTotals[category], currency: "IRT" },
      percentage: allocated[category],
    })),
    growth,
    bestPerformer,
  };
}

function shiftIsoDateMonth(date: string, months: number) {
  const [yearPart, monthPart, dayPart] = date.split("-");
  const year = Number(yearPart);
  const month = Number(monthPart);
  const day = Number(dayPart);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new RangeError("Asset history reference date must be YYYY-MM-DD.");
  }
  const index = year * 12 + month - 1 - months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

// Filters and totals the sample value history relative to an explicit date.
export function getAssetValueHistory(
  assets: readonly Asset[],
  period: AssetPeriod,
  today: string,
) {
  const cutoff =
    period === "all"
      ? undefined
      : shiftIsoDateMonth(
          today,
          period === "1m" ? 1 : period === "3m" ? 3 : 12,
        );
  const totals = new Map<string, number>();
  for (const asset of assets) {
    for (const point of asset.history) {
      if (cutoff && point.date < cutoff) continue;
      checkedAmount(point.value);
      totals.set(
        point.date,
        addInteger(totals.get(point.date) ?? 0, point.value.amount),
      );
    }
  }
  return [...totals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([date, amount]) => ({ date, value: { amount, currency: "IRT" } }));
}
