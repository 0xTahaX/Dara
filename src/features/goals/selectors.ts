import {
  getJalaliMonthLength,
  jalaliToIsoDate,
} from "@/lib/format/jalali-date";
import { getTodayIso } from "@/lib/format/today";
import type { Money as LegacyMoney } from "@/features/shared/types";
import { basisPointsToNumberForDisplay, unwrapOrThrow } from "@/lib/money";
import type { Goal as LegacyGoal } from "./types";
import * as domain from "./domain";
import {
  toDomainMoney,
  toLegacyMoney,
} from "@/features/shared/domain-money-adapter";

function toDomainGoal(goal: LegacyGoal): domain.Goal {
  const contributionIds = new Set<string>();
  const contributions = goal.contributions.flatMap((item) => {
    if (item.status === "void" || contributionIds.has(item.id)) return [];
    contributionIds.add(item.id);
    return [
      {
        id: item.id,
        date: item.date.slice(0, 10),
        amount: toDomainMoney(item.amount),
      },
    ];
  });
  return {
    id: goal.id,
    title: goal.title,
    target: toDomainMoney(goal.targetAmount),
    startDate: goal.startDate.slice(0, 10),
    dueDate: goal.dueDate.slice(0, 10),
    status: goal.status,
    contributions,
  };
}

export function getGoalCurrentAmount(goal: LegacyGoal): LegacyMoney {
  if (goal.currentAmount) return goal.currentAmount;
  return toLegacyMoney(
    unwrapOrThrow(domain.getGoalCurrentAmount(toDomainGoal(goal))),
  );
}

export function getGoalRemaining(goal: LegacyGoal): LegacyMoney {
  if (goal.remainingAmount) return goal.remainingAmount;
  return toLegacyMoney(
    unwrapOrThrow(domain.getGoalRemaining(toDomainGoal(goal))),
  );
}

export function getGoalProgressBasisPoints(goal: LegacyGoal): bigint {
  return goal.progressBp === undefined
    ? unwrapOrThrow(domain.getGoalProgressBp(toDomainGoal(goal)))
    : BigInt(goal.progressBp);
}

// Uses bigint-domain progress and converts only at the number-returning display boundary.
export function getGoalProgressPercent(goal: LegacyGoal): number {
  if (goal.targetAmount.amount <= 0) return 0;
  return unwrapOrThrow(
    basisPointsToNumberForDisplay(getGoalProgressBasisPoints(goal)),
  );
}

export function getOverallGoalProgress(goals: readonly LegacyGoal[]) {
  if (goals.some((goal) => goal.targetAmount.currency !== "IRT")) {
    throw new TypeError(
      "Legacy goal summary supports IRT only; use the per-currency domain summary.",
    );
  }
  const savedMinor = goals.reduce(
    (total, goal) => total + BigInt(getGoalCurrentAmount(goal).amount),
    0n,
  );
  const targetMinor = goals.reduce(
    (total, goal) => total + BigInt(goal.targetAmount.amount),
    0n,
  );
  const cappedSaved = savedMinor > targetMinor ? targetMinor : savedMinor;
  const percentageBp = targetMinor > 0n ? (cappedSaved * 10_000n) / targetMinor : 0n;
  const percentage = unwrapOrThrow(basisPointsToNumberForDisplay(percentageBp));
  return {
    saved: toLegacyMoney({ amount: savedMinor, currency: "IRT" }),
    target: toLegacyMoney({ amount: targetMinor, currency: "IRT" }),
    percentage,
    percentageBp,
  };
}

export function getTotalSavedThisMonth(
  goals: readonly LegacyGoal[],
  todayOrMonth: string,
): LegacyMoney {
  if (goals.every((goal) => goal.savedThisMonth !== undefined)) {
    const total = goals.reduce(
      (sum, goal) => sum + BigInt(goal.savedThisMonth?.amount ?? 0),
      0n,
    );
    if (total > BigInt(Number.MAX_SAFE_INTEGER))
      throw new RangeError("Goal monthly total exceeds the exact display range.");
    return { amount: Number(total), currency: "IRT" };
  }
  const today = /^\d{4}-(0[1-9]|1[0-2])$/.test(todayOrMonth)
    ? jalaliToIsoDate({
        year: Number(todayOrMonth.slice(0, 4)),
        month: Number(todayOrMonth.slice(5, 7)),
        day: getJalaliMonthLength(
          Number(todayOrMonth.slice(0, 4)),
          Number(todayOrMonth.slice(5, 7)),
        ),
      })
    : todayOrMonth.slice(0, 10);
  const values = unwrapOrThrow(
    domain.getTotalSavedThisMonth(goals.map(toDomainGoal), today),
  );
  const irt = values.find((item) => item.currency === "IRT");
  if (values.some((item) => item.currency !== "IRT"))
    throw new TypeError("Legacy goal monthly summary supports IRT only.");
  return irt ? toLegacyMoney(irt) : { amount: 0, currency: "IRT" };
}

// Estimates from the preceding full Jalali months, using an explicit date and window.
export function getEstimatedCompletionDate(
  goal: LegacyGoal,
  asOf: Date | string,
  months = 6,
): Date | undefined {
  const today = asOf instanceof Date ? getTodayIso(asOf) : asOf.slice(0, 10);
  const estimate = unwrapOrThrow(
    domain.estimateGoalCompletion(toDomainGoal(goal), months, today),
  );
  return estimate ? new Date(`${estimate}T12:00:00.000Z`) : undefined;
}

export function getGoalCompleted(goal: LegacyGoal): boolean {
  return goal.completed ?? unwrapOrThrow(domain.isGoalCompleted(toDomainGoal(goal)));
}

// Picks the highest-priority active goal, then earliest due date and title.
export function getGoalDisplayMetrics(goal: LegacyGoal) {
  return {
    current: getGoalCurrentAmount(goal),
    remaining: getGoalRemaining(goal),
    progressBp: getGoalProgressBasisPoints(goal),
    progressPercent: getGoalProgressPercent(goal),
  };
}

export function getFeaturedGoal(goals: readonly LegacyGoal[]): LegacyGoal | null {
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return [...goals]
    .filter((goal) => !goal.archived && goal.status === "in_progress")
    .sort((a, b) => rank[a.priority] - rank[b.priority] ||
      (a.dueDate || "9999-12-31").localeCompare(b.dueDate || "9999-12-31") ||
      a.title.localeCompare(b.title, "fa"))[0] ?? null;
}
