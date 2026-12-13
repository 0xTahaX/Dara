import { describe, expect, it } from "vitest";
import {
  getBestMonth,
  getBestMonthNet,
  getSavingsRate,
  getSavingsRateBp,
} from "@/features/reports/selectors";

describe("report selectors", () => {
  it("keeps signed savings-rate precision until presentation and handles zero income", () => {
    expect(
      getSavingsRate(
        { amount: 3, currency: "IRT" },
        { amount: 1, currency: "IRT" },
      ),
    ).toBeCloseTo(100 / 3);
    expect(
      getSavingsRate(
        { amount: 3, currency: "IRT" },
        { amount: -1, currency: "IRT" },
      ),
    ).toBeCloseTo(-100 / 3);
    expect(
      getSavingsRate(
        { amount: 0, currency: "IRT" },
        { amount: 0, currency: "IRT" },
      ),
    ).toBe(0);
  });

  it("returns exact basis points and null when income is zero", () => {
    expect(
      getSavingsRateBp(
        { amount: 3, currency: "IRT" },
        { amount: 2, currency: "IRT" },
      ),
    ).toBe(3333n);
    expect(
      getSavingsRateBp(
        { amount: 3, currency: "IRT" },
        { amount: 4, currency: "IRT" },
      ),
    ).toBe(-3334n);
    expect(
      getSavingsRateBp(
        { amount: 0, currency: "IRT" },
        { amount: 0, currency: "IRT" },
      ),
    ).toBeNull();
  });

  it("selects the best month from the supplied trend and handles empty data", () => {
    expect(
      getBestMonth([
        { month: "1405-07", income: 100, expense: 60 },
        { month: "1405-08", income: 80, expense: 20 },
      ])?.month,
    ).toBe("1405-08");
    expect(getBestMonth([])).toBeUndefined();
    const tied = [
      { month: "1405-07", income: 10, expense: 2 },
      { month: "1405-08", income: 20, expense: 12 },
    ];
    expect(getBestMonth(tied)?.month).toBe("1405-07");
    expect(getBestMonthNet(tied[0]!)).toEqual({ amount: 8, currency: "IRT" });
  });
});
