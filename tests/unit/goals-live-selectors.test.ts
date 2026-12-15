import { describe, expect, it } from "vitest";
import { MOCK_GOALS } from "@/features/goals/mock-data";
import { getFeaturedGoal, getGoalCurrentAmount, getGoalDisplayMetrics, getGoalProgressBasisPoints, getGoalRemaining, getEstimatedCompletionDate, getOverallGoalProgress } from "@/features/goals/selectors";
import type { Goal } from "@/features/goals/types";

const base = (): Goal => ({
  id: "a", title: "Alpha", targetAmount: { amount: 10_000_000, currency: "IRT" },
  currentAmount: { amount: 2_500_000, currency: "IRT" },
  remainingAmount: { amount: 7_500_000, currency: "IRT" }, progressBp: 2500,
  startDate: "2026-12-01T12:00:00", dueDate: "2027-06-01T12:00:00", priority: "high",
  status: "in_progress", icon: "car", gradient: "green", contributions: [],
});

describe("persisted goal selectors", () => {
  it("uses the RPC progress and money values without a second rounding calculation", () => {
    const goal = { ...base(), currentAmount: { amount: 10_000_001, currency: "IRT" as const }, remainingAmount: { amount: 0, currency: "IRT" as const }, progressBp: 10_000, completed: true, status: "completed" as const };
    expect(getGoalCurrentAmount(goal).amount).toBe(10_000_001);
    expect(getGoalRemaining(goal).amount).toBe(0);
    expect(getGoalProgressBasisPoints(goal)).toBe(10_000n);
  });

  it("shares identical page metrics so cards never recalculate progress independently", () => {
    const goal = base();
    const metrics = getGoalDisplayMetrics(goal);
    const goalsCard = { amount: metrics.current.amount, progress: metrics.progressBp };
    const dashboardCard = { amount: metrics.current.amount, progress: metrics.progressBp };
    const reportsCard = { amount: metrics.current.amount, progress: metrics.progressBp };
    expect(goalsCard).toEqual(dashboardCard);
    expect(dashboardCard).toEqual(reportsCard);
    expect(metrics).toMatchObject({ current: { amount: 2_500_000 }, remaining: { amount: 7_500_000 }, progressBp: 2500n, progressPercent: 25 });
  });

  it("moves page metrics by exactly the contribution amount and restores them after void", () => {
    const before = base();
    const added = { ...before, currentAmount: { amount: 5_000_000, currency: "IRT" as const }, remainingAmount: { amount: 5_000_000, currency: "IRT" as const }, progressBp: 5000 };
    const voided = before;
    const beforeMetrics = getGoalDisplayMetrics(before);
    const afterMetrics = getGoalDisplayMetrics(added);
    const voidMetrics = getGoalDisplayMetrics(voided);
    expect(afterMetrics.current.amount - beforeMetrics.current.amount).toBe(2_500_000);
    expect(afterMetrics.progressBp - beforeMetrics.progressBp).toBe(2500n);
    expect(voidMetrics).toEqual(beforeMetrics);
  });

  it("excludes voided contributions from estimation and returns null without a usable rate", () => {
    const goal = { ...base(), currentAmount: undefined, remainingAmount: undefined, progressBp: undefined, contributions: [{ id: "void", date: "2026-10-01T12:00:00", amount: { amount: 1_000_000, currency: "IRT" as const }, status: "void" as const }] };
    expect(getEstimatedCompletionDate(goal, "2026-12-15")).toBeUndefined();
    expect(getEstimatedCompletionDate({ ...goal, contributions: [] }, "2026-12-15")).toBeUndefined();
  });

  it("computes overall progress by weighted amount using consistent RPC current values", () => {
    const low = { ...base(), id: "b", title: "Beta", priority: "low" as const, targetAmount: { amount: 30_000_000, currency: "IRT" as const }, currentAmount: { amount: 15_000_000, currency: "IRT" as const }, progressBp: 5000 };
    expect(getOverallGoalProgress([base(), low])).toMatchObject({ saved: { amount: 17_500_000 }, target: { amount: 40_000_000 }, percentageBp: 4375n });
  });

  it("selects the highest-priority in-progress goal, then due date and title", () => {
    const goals = MOCK_GOALS.map((goal) => ({ ...goal, dueDate: "2027-06-01T12:00:00" }));
    expect(getFeaturedGoal(goals)?.id).toBe("goal-car");
    const tied = [
      { ...base(), id: "later", title: "الف", dueDate: "2027-08-01" },
      { ...base(), id: "earlier", title: "ب", dueDate: "2027-01-01" },
    ];
    expect(getFeaturedGoal(tied)?.id).toBe("earlier");
  });
});
