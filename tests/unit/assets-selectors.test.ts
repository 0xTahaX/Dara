import { describe, expect, it } from "vitest";
import { getTotalBalance } from "@/features/accounts/selectors";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import { assetsRepository } from "@/features/assets/repository";
import {
  getAssetSummary,
  getAssetValueHistory,
} from "@/features/assets/selectors";
import type { Asset } from "@/features/assets/types";

const asset = (
  id: string,
  category: Asset["category"],
  value: number,
  costBasis: number,
): Asset => ({
  id,
  name: id,
  category,
  value: { amount: value, currency: "IRT" },
  costBasis: { amount: costBasis, currency: "IRT" },
  history: [],
});

describe("asset selectors", () => {
  it("totals values and category shares without losing the donut percentage point", () => {
    const summary = getAssetSummary([
      asset("cash", "cash", 50, 10),
      asset("crypto", "crypto", 30, 10),
      asset("fund", "investment", 20, 10),
      asset("gold", "gold_fx", 1, 0),
    ]);
    expect(summary.total.amount).toBe(101);
    expect(summary.categoryTotals.cash.amount).toBe(50);
    expect(
      summary.distribution.reduce(
        (total, item) => total + item.percentageBasisPoints,
        0n,
      ),
    ).toBe(10_000n);
    expect(summary.categoryShares.cash).toBe(49.51);
  });

  it("ranks growth with integer ratios and ignores zero-cost assets for best performer", () => {
    const summary = getAssetSummary([
      asset("low", "crypto", 120, 100),
      asset("high", "investment", 150, 100),
      asset("free", "other", 900, 0),
    ]);
    expect(
      summary.growth.find((item) => item.asset.id === "low")?.growthBasisPoints,
    ).toBe(2_000n);
    expect(
      summary.growth.find((item) => item.asset.id === "free")
        ?.growthBasisPoints,
    ).toBeUndefined();
    expect(summary.bestPerformer?.asset.id).toBe("high");
  });

  it("handles empty assets and zero cost basis", () => {
    const empty = getAssetSummary([]);
    expect(empty.total.amount).toBe(0);
    expect(empty.bestPerformer).toBeUndefined();
    expect(empty.distribution.every((item) => item.percentage === 0)).toBe(
      true,
    );
  });

  it("filters value history by an explicit today date", async () => {
    const assets = await assetsRepository.list();
    expect(getAssetValueHistory(assets, "1m", "2026-12-07")).toHaveLength(2);
    expect(getAssetValueHistory(assets, "3m", "2026-12-07")).toHaveLength(3);
    expect(
      getAssetValueHistory(assets, "all", "2026-12-07").length,
    ).toBeGreaterThan(3);
  });

  it("sets the cash-category value from the account selector", async () => {
    const assets = await assetsRepository.list();
    const expected = getTotalBalance(MOCK_ACCOUNTS, MOCK_TRANSACTIONS);
    const actual = getAssetSummary(assets).categoryTotals.cash;
    expect(actual).toEqual(expected);
  });
});
