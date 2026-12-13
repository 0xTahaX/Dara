import { isIsoDate } from "@/lib/format/jalali-date";
import { percentBreakdown, ratioBp, sum } from "@/lib/money";
import { err, ok } from "@/lib/money";
import type { CurrencyCode, Money, Result } from "@/lib/money";
import type {
  AssetCategory,
  AssetDistributionGroup,
  AssetPeriod,
} from "./types";

export type AssetHistoryPoint = Readonly<{ date: string; value: Money }>;
export type Asset = Readonly<{
  id: string;
  name: string;
  category: AssetCategory;
  value: Money;
  costBasis: Money;
  history: readonly AssetHistoryPoint[];
}>;
export type AssetGrowth = Readonly<{
  asset: Asset;
  growth: Money;
  growthBasisPoints: bigint | null;
}>;
export type AssetDistribution = Readonly<{
  category: AssetDistributionGroup;
  value: Money;
  percentageBp: bigint;
}>;
export type CurrencyAssetSummary = Readonly<{
  currency: CurrencyCode;
  total: Money;
  categoryTotals: Readonly<Record<AssetCategory, Money>>;
  categorySharesBp: Readonly<Record<AssetCategory, bigint>>;
  distribution: readonly AssetDistribution[];
  growth: readonly AssetGrowth[];
  bestPerformer?: AssetGrowth;
}>;

const categories: readonly AssetCategory[] = [
  "cash",
  "crypto",
  "investment",
  "gold_fx",
  "other",
];
const groupCategories: readonly AssetDistributionGroup[] = [
  "cash",
  "crypto",
  "investment",
  "other",
];
function fail(code: string, field?: string) {
  return err({ code, ...(field ? { field } : {}) });
}

export function validateAsset(asset: Asset): Result<Asset> {
  if (!asset.id.trim()) return fail("INVALID_ASSET_ID", "id");
  if (asset.value.currency !== asset.costBasis.currency)
    return fail("CURRENCY_MISMATCH", "costBasis");
  if (asset.value.amount < 0n || asset.costBasis.amount < 0n)
    return fail("INVALID_AMOUNT", "value");
  return ok(asset);
}

function groupAmounts(
  totals: Record<AssetCategory, Money>,
  currency: CurrencyCode,
): Record<AssetDistributionGroup, Money> {
  return {
    cash: totals.cash,
    crypto: totals.crypto,
    investment: totals.investment,
    other: { amount: totals.gold_fx.amount + totals.other.amount, currency },
  };
}

export function getAssetSummary(
  assets: readonly Asset[],
): Result<readonly CurrencyAssetSummary[]> {
  const byCurrency = new Map<CurrencyCode, Asset[]>();
  for (const asset of assets) {
    const valid = validateAsset(asset);
    if (!valid.ok) return valid;
    const list = byCurrency.get(asset.value.currency) ?? [];
    list.push(asset);
    byCurrency.set(asset.value.currency, list);
  }
  const summaries: CurrencyAssetSummary[] = [];
  for (const [currency, group] of byCurrency) {
    const categoryTotals = Object.fromEntries(
      categories.map((category) => [category, { amount: 0n, currency }]),
    ) as Record<AssetCategory, Money>;
    for (const asset of group)
      categoryTotals[asset.category] = {
        amount: categoryTotals[asset.category].amount + asset.value.amount,
        currency,
      };
    const total = sum(Object.values(categoryTotals), currency);
    if (!total.ok) return total;
    const categoryShares = categories.map((category) => ({
      category,
      amount: categoryTotals[category],
    }));
    const categoryBpResult =
      total.value.amount > 0n
        ? percentBreakdown(categoryShares)
        : ok(categoryShares.map((item) => ({ ...item, percentageBp: 0n })));
    if (!categoryBpResult.ok) return categoryBpResult;
    const categorySharesBp = Object.fromEntries(
      categoryBpResult.value.map((item) => [item.category, item.percentageBp]),
    ) as Record<AssetCategory, bigint>;
    const grouped = groupAmounts(categoryTotals, currency);
    const distributionInput = groupCategories.map((category) => ({
      category,
      amount: grouped[category],
    }));
    const distributionResult =
      total.value.amount > 0n
        ? percentBreakdown(distributionInput)
        : ok(distributionInput.map((item) => ({ ...item, percentageBp: 0n })));
    if (!distributionResult.ok) return distributionResult;
    const distribution: AssetDistribution[] = distributionResult.value.map(
      (item) => ({
        category: item.category,
        value: item.amount,
        percentageBp: item.percentageBp,
      }),
    );
    const growth: AssetGrowth[] = group.map((asset) => {
      const amount = asset.value.amount - asset.costBasis.amount;
      const percentage =
        asset.costBasis.amount === 0n
          ? null
          : ratioBp({ amount, currency }, asset.costBasis);
      return {
        asset,
        growth: { amount, currency },
        growthBasisPoints:
          percentage && percentage.ok ? percentage.value : null,
      };
    });
    const candidates = growth.filter((item) => item.growthBasisPoints !== null);
    let bestPerformer: AssetGrowth | undefined;
    for (const candidate of candidates) {
      if (!bestPerformer) {
        bestPerformer = candidate;
        continue;
      }
      const left =
        candidate.growth.amount * bestPerformer.asset.costBasis.amount;
      const right =
        bestPerformer.growth.amount * candidate.asset.costBasis.amount;
      if (left > right) bestPerformer = candidate;
    }
    summaries.push({
      currency,
      total: total.value,
      categoryTotals,
      categorySharesBp,
      distribution,
      growth,
      ...(bestPerformer ? { bestPerformer } : {}),
    });
  }
  return ok(summaries);
}

function shiftIsoMonth(date: string, months: number): string {
  const [yearText, monthText, dayText] = date.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const index = year * 12 + month - 1 - months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return `${String(targetYear).padStart(4, "0")}-${String(targetMonth).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}

export function getAssetValueHistory(
  assets: readonly Asset[],
  period: AssetPeriod,
  today: string,
): Result<readonly { date: string; values: readonly Money[] }[]> {
  if (!isIsoDate(today)) return fail("INVALID_DATE", "today");
  const monthCount =
    period === "1m" ? 1 : period === "3m" ? 3 : period === "1y" ? 12 : 0;
  const cutoff = monthCount ? shiftIsoMonth(today, monthCount) : undefined;
  const byDate = new Map<string, Map<CurrencyCode, bigint>>();
  for (const asset of assets) {
    const valid = validateAsset(asset);
    if (!valid.ok) return valid;
    for (const point of asset.history) {
      if (!isIsoDate(point.date)) return fail("INVALID_DATE", "history.date");
      if (cutoff && point.date < cutoff) continue;
      const currencies =
        byDate.get(point.date) ?? new Map<CurrencyCode, bigint>();
      currencies.set(
        point.value.currency,
        (currencies.get(point.value.currency) ?? 0n) + point.value.amount,
      );
      byDate.set(point.date, currencies);
    }
  }
  return ok(
    [...byDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, currencies]) => ({
        date,
        values: [...currencies.entries()].map(([currency, amount]) => ({
          amount,
          currency,
        })),
      })),
  );
}
