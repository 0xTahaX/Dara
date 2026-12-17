import { describe, expect, it } from "vitest";
import { getJalaliDateKey, formatJalaliDate } from "@/lib/format/dates";
import {
  getEstimatedCompletionDate,
  getGoalCurrentAmount,
  getGoalProgressPercent,
  getGoalRemaining,
  getOverallGoalProgress,
  getTotalSavedThisMonth,
} from "@/features/goals/selectors";
import { MOCK_GOALS } from "@/features/goals/mock-data";
import type { Goal } from "@/features/goals/types";

const goal = (overrides: Partial<Goal> = {}): Goal => ({
  id: "test-goal",
  title: "هدف آزمایشی",
  targetAmount: { amount: 100, currency: "IRT" },
  startDate: "2025-03-20T12:00:00",
  dueDate: "2026-03-20T12:00:00",
  priority: "medium",
  status: "in_progress",
  icon: "car",
  gradient: "green",
  contributions: [],
  ...overrides,
});

describe("goal selectors", () => {
  it("sums distinct contributions once and clamps remaining and progress", () => {
    const current = goal({
      contributions: [
        {
          id: "same",
          date: "2025-03-20T12:00:00",
          amount: { amount: 70, currency: "IRT" },
        },
        {
          id: "same",
          date: "2025-03-20T12:00:00",
          amount: { amount: 70, currency: "IRT" },
        },
        {
          id: "extra",
          date: "2025-03-20T12:00:00",
          amount: { amount: 80, currency: "IRT" },
        },
      ],
    });
    expect(getGoalCurrentAmount(current).amount).toBe(150);
    expect(getGoalRemaining(current).amount).toBe(0);
    expect(getGoalProgressPercent(current)).toBe(100);
    expect(
      getGoalProgressPercent(
        goal({ targetAmount: { amount: 0, currency: "IRT" } }),
      ),
    ).toBe(0);
  });

  it("keeps fractional percentage precision until presentation", () => {
    const partial = goal({
      targetAmount: { amount: 3, currency: "IRT" },
      contributions: [
        {
          id: "one-third",
          date: "2025-03-20T12:00:00",
          amount: { amount: 1, currency: "IRT" },
        },
      ],
    });
    expect(getGoalProgressPercent(partial)).toBeCloseTo(100 / 3);
    expect(getOverallGoalProgress([partial]).percentage).toBeCloseTo(100 / 3);
  });

  it("returns zero-safe progress for empty and underfunded goals", () => {
    expect(getGoalCurrentAmount(goal()).amount).toBe(0);
    expect(getGoalRemaining(goal()).amount).toBe(100);
    expect(getGoalProgressPercent(goal())).toBe(0);
    expect(getOverallGoalProgress([])).toEqual({
      saved: { amount: 0, currency: "IRT" },
      target: { amount: 0, currency: "IRT" },
      percentage: 0,
      percentageBp: 0n,
    });
  });

  it("calculates Jalali monthly savings across the year boundary", () => {
    const saved = getTotalSavedThisMonth(MOCK_GOALS, "1405-09");
    expect(saved.amount).toBe(140_000_000);
    expect(getJalaliDateKey("2026-12-05T12:00:00").slice(0, 7)).toBe("1405-09");
  });

  it("estimates completion across Esfand 30 in a leap Jalali year", () => {
    const current = goal({
      targetAmount: { amount: 140, currency: "IRT" },
      startDate: "2024-03-20T12:00:00",
      contributions: [
        {
          id: "leap-save",
          date: "2024-10-22T12:00:00",
          amount: { amount: 120, currency: "IRT" },
        },
      ],
    });
    const estimate = getEstimatedCompletionDate(current, "2025-03-20T12:00:00");
    expect(formatJalaliDate("2025-03-20T12:00:00", "short")).toBe("۱۴۰۳/۱۲/۳۰");
    expect(estimate).toBeDefined();
    expect(formatJalaliDate(estimate!, "short")).toBe("۱۴۰۴/۰۱/۳۰");
    expect(
      getEstimatedCompletionDate(goal(), "2025-03-20T12:00:00"),
    ).toBeUndefined();
  });
});
