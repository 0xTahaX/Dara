import { describe, expect, it } from "vitest";
import type { Money } from "@/lib/money";
import { getAssetSummary } from "@/features/assets/domain";

const m = (amount: bigint, currency: "IRT" | "USD" = "IRT"): Money => ({
  amount,
  currency,
});
const asset = (
  id: string,
  value: bigint,
  cost: bigint,
  category: "cash" | "crypto" | "investment" | "gold_fx" | "other" = "other",
  currency: "IRT" | "USD" = "IRT",
) => ({
  id,
  name: id,
  category,
  value: m(value, currency),
  costBasis: m(cost, currency),
  history: [],
});

describe("asset domain", () => {
  it("allocates category and legend percentages in exact basis points", () => {
    const result = getAssetSummary([
      asset("cash", 1n, 1n, "cash"),
      asset("crypto", 1n, 1n, "crypto"),
      asset("fund", 1n, 1n, "investment"),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const summary = result.value[0]!;
    expect(
      Object.values(summary.categorySharesBp).reduce((sum, bp) => sum + bp, 0n),
    ).toBe(10_000n);
    expect(
      summary.distribution.reduce((sum, item) => sum + item.percentageBp, 0n),
    ).toBe(10_000n);
    expect(summary.distribution.map((item) => item.percentageBp)).toEqual([
      3_334n,
      3_333n,
      3_333n,
      0n,
    ]);
  });

  it("returns null growth for zero cost basis and ranks exact returns", () => {
    const result = getAssetSummary([
      asset("zero-cost", 100n, 0n),
      asset("twenty-percent", 120n, 100n, "crypto"),
      asset("fifty-percent", 150n, 100n, "investment"),
    ]);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.value[0]?.growth.map((item) => [
        item.asset.id,
        item.growthBasisPoints,
      ]),
    ).toEqual([
      ["zero-cost", null],
      ["twenty-percent", 2_000n],
      ["fifty-percent", 5_000n],
    ]);
    expect(result.value[0]?.bestPerformer?.asset.id).toBe("fifty-percent");
  });

  it("keeps different asset currencies in separate summaries and handles empty input", () => {
    const result = getAssetSummary([
      asset("irt", 5n, 2n),
      asset("usd", 7n, 3n, "crypto", "USD"),
    ]);
    expect(result).toMatchObject({
      ok: true,
      value: [{ currency: "IRT" }, { currency: "USD" }],
    });
    expect(getAssetSummary([])).toEqual({ ok: true, value: [] });
  });
});
