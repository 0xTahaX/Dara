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
    if (contributionIds.has(item.id)) return [];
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
  return toLegacyMoney(
    unwrapOrThrow(domain.getGoalCurrentAmount(toDomainGoal(goal))),
  );
}

export function getGoalRemaining(goal: LegacyGoal): LegacyMoney {
  return toLegacyMoney(
    unwrapOrThrow(domain.getGoalRemaining(toDomainGoal(goal))),
  );
}

export function getGoalProgressBasisPoints(goal: LegacyGoal): bigint {
  return unwrapOrThrow(domain.getGoalProgressBp(toDomainGoal(goal)));
}

// Uses bigint-domain progress and converts only at the number-returning display boundary.
export function getGoalProgressPercent(goal: LegacyGoal): number {
  if (goal.targetAmount.amount <= 0) return 0;
  return unwrapOrThrow(
    basisPointsToNumberForDisplay(getGoalProgressBasisPoints(goal)),
  );
}

export function getOverallGoalProgress(goals: readonly LegacyGoal[]) {
  const results = unwrapOrThrow(
    domain.getOverallGoalProgress(goals.map(toDomainGoal)),
  );
  const result = results.find((item) => item.currency === "IRT");
  if (results.some((item) => item.currency !== "IRT")) {
    throw new TypeError(
      "Legacy goal summary supports IRT only; use the per-currency domain summary.",
    );
  }
  if (!result) {
    return {
      saved: { amount: 0, currency: "IRT" as const },
      target: { amount: 0, currency: "IRT" as const },
      percentage: 0,
      percentageBp: 0n,
    };
  }
  const percentage = unwrapOrThrow(
    basisPointsToNumberForDisplay(result.percentageBp),
  );
  return {
    saved: toLegacyMoney(result.saved),
    target: toLegacyMoney(result.target),
    percentage,
    percentageBp: result.percentageBp,
  };
}

export function getTotalSavedThisMonth(
  goals: readonly LegacyGoal[],
  todayOrMonth: string,
): LegacyMoney {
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
  return unwrapOrThrow(domain.isGoalCompleted(toDomainGoal(goal)));
}
