import {
  getJalaliMonthLength,
  isIsoDate,
  isoToJalaliParts,
  jalaliToIsoDate,
} from "@/lib/format/jalali-date";
import { err, ok, ratioBp, sub, sum } from "@/lib/money";
import type { CurrencyCode, Money, Result } from "@/lib/money";
import { getJalaliRangePreset } from "@/lib/format/jalali-date";

export type GoalContribution = Readonly<{
  id: string;
  date: string;
  amount: Money;
}>;
export type Goal = Readonly<{
  id: string;
  title: string;
  target: Money;
  startDate: string;
  dueDate: string;
  status: "in_progress" | "completed";
  contributions: readonly GoalContribution[];
}>;

function fail(code: string, field?: string) {
  return err({ code, ...(field ? { field } : {}) });
}

export function createGoal(
  input: Omit<Goal, "status" | "contributions">,
): Result<Goal> {
  if (!input.id.trim()) return fail("INVALID_GOAL_ID", "id");
  if (!input.title.trim()) return fail("INVALID_TITLE", "title");
  if (input.target.amount <= 0n) return fail("INVALID_TARGET", "target");
  if (
    !isIsoDate(input.startDate) ||
    !isIsoDate(input.dueDate) ||
    input.dueDate <= input.startDate
  )
    return fail("INVALID_DATE_RANGE", "dueDate");
  return ok({ ...input, status: "in_progress", contributions: [] });
}

export function addContribution(
  goal: Goal,
  contribution: GoalContribution,
): Result<Goal> {
  if (!contribution.id.trim()) return fail("INVALID_CONTRIBUTION_ID", "id");
  if (goal.contributions.some((item) => item.id === contribution.id))
    return fail("DUPLICATE_CONTRIBUTION", "id");
  if (contribution.amount.amount <= 0n) return fail("INVALID_AMOUNT", "amount");
  if (contribution.amount.currency !== goal.target.currency)
    return fail("CURRENCY_MISMATCH", "amount");
  if (
    !isIsoDate(contribution.date) ||
    contribution.date < goal.startDate ||
    contribution.date > goal.dueDate
  )
    return fail("INVALID_CONTRIBUTION_DATE", "date");
  return ok({ ...goal, contributions: [...goal.contributions, contribution] });
}

export function getGoalCurrentAmount(goal: Goal): Result<Money> {
  const ids = new Set<string>();
  for (const contribution of goal.contributions) {
    if (!contribution.id.trim()) return fail("INVALID_CONTRIBUTION_ID", "id");
    if (ids.has(contribution.id)) return fail("DUPLICATE_CONTRIBUTION", "id");
    ids.add(contribution.id);
    if (contribution.amount.currency !== goal.target.currency)
      return fail("CURRENCY_MISMATCH", "contribution.amount");
    if (contribution.amount.amount <= 0n)
      return fail("INVALID_AMOUNT", "contribution.amount");
    if (
      !isIsoDate(contribution.date) ||
      contribution.date < goal.startDate ||
      contribution.date > goal.dueDate
    ) {
      return fail("INVALID_CONTRIBUTION_DATE", "date");
    }
  }
  return sum(
    goal.contributions.map((item) => item.amount),
    goal.target.currency,
  );
}

export function getGoalRemaining(goal: Goal): Result<Money> {
  const current = getGoalCurrentAmount(goal);
  if (!current.ok) return current;
  const remaining = sub(goal.target, current.value);
  if (!remaining.ok) return remaining;
  return ok(
    remaining.value.amount > 0n
      ? remaining.value
      : { amount: 0n, currency: goal.target.currency },
  );
}

export function getGoalProgressBp(goal: Goal): Result<bigint> {
  if (goal.target.amount <= 0n) return fail("INVALID_TARGET", "target");
  const current = getGoalCurrentAmount(goal);
  if (!current.ok) return current;
  const capped =
    current.value.amount < 0n
      ? 0n
      : current.value.amount > goal.target.amount
        ? goal.target.amount
        : current.value.amount;
  const progress = ratioBp(
    { amount: capped, currency: goal.target.currency },
    goal.target,
  );
  if (!progress.ok) return progress;
  return ok(
    progress.value === null
      ? 0n
      : progress.value > 10_000n
        ? 10_000n
        : progress.value,
  );
}

export function isGoalCompleted(goal: Goal): Result<boolean> {
  const remaining = getGoalRemaining(goal);
  return remaining.ok ? ok(remaining.value.amount === 0n) : remaining;
}

export type OverallGoalProgress = Readonly<{
  currency: CurrencyCode;
  saved: Money;
  target: Money;
  percentageBp: bigint;
}>;

export function getOverallGoalProgress(
  goals: readonly Goal[],
): Result<readonly OverallGoalProgress[]> {
  const totals = new Map<CurrencyCode, { saved: bigint; target: bigint }>();
  for (const goal of goals) {
    const current = getGoalCurrentAmount(goal);
    if (!current.ok) return current;
    const item = totals.get(goal.target.currency) ?? { saved: 0n, target: 0n };
    item.saved += current.value.amount;
    item.target += goal.target.amount;
    totals.set(goal.target.currency, item);
  }
  return ok(
    [...totals.entries()].map(([currency, item]) => {
      const denominator = item.target;
      const numerator = item.saved > denominator ? denominator : item.saved;
      const bp = denominator <= 0n ? 0n : (numerator * 10_000n) / denominator;
      return {
        currency,
        saved: { amount: item.saved, currency },
        target: { amount: item.target, currency },
        percentageBp: bp,
      };
    }),
  );
}

export function getTotalSavedThisMonth(
  goals: readonly Goal[],
  today: string,
): Result<readonly Money[]> {
  if (!isIsoDate(today)) return fail("INVALID_DATE", "today");
  const range = getJalaliRangePreset("this-month", today);
  const totals = new Map<CurrencyCode, bigint>();
  for (const goal of goals) {
    for (const contribution of goal.contributions) {
      if (contribution.date >= range.from && contribution.date <= range.to) {
        totals.set(
          contribution.amount.currency,
          (totals.get(contribution.amount.currency) ?? 0n) +
            contribution.amount.amount,
        );
      }
    }
  }
  return ok(
    [...totals.entries()].map(([currency, amount]) => ({ amount, currency })),
  );
}

function monthStartOffset(today: string, offset: number): string {
  const { year, month } = isoToJalaliParts(today);
  const monthIndex = year * 12 + month - 1 + offset;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = (monthIndex % 12) + 1;
  return jalaliToIsoDate({ year: targetYear, month: targetMonth, day: 1 });
}

function addJalaliMonths(date: string, months: number): string {
  const { year, month, day } = isoToJalaliParts(date);
  const index = year * 12 + month - 1 + months;
  const targetYear = Math.floor(index / 12);
  const targetMonth = (index % 12) + 1;
  return jalaliToIsoDate({
    year: targetYear,
    month: targetMonth,
    day: Math.min(day, getJalaliMonthLength(targetYear, targetMonth)),
  });
}

// Estimates completion from the average across N preceding full Jalali months.
export function estimateGoalCompletion(
  goal: Goal,
  months: number,
  today: string,
): Result<string | null> {
  if (!isIsoDate(today)) return fail("INVALID_DATE", "today");
  if (!Number.isSafeInteger(months) || months < 1)
    return fail("INVALID_MONTH_WINDOW", "months");
  const remaining = getGoalRemaining(goal);
  if (!remaining.ok) return remaining;
  if (remaining.value.amount === 0n) return ok(null);
  const start = monthStartOffset(today, -months);
  const end = monthStartOffset(today, 0);
  let sumSaved = 0n;
  for (const item of goal.contributions) {
    if (item.date >= start && item.date < end) sumSaved += item.amount.amount;
  }
  const average = sumSaved / BigInt(months);
  if (average <= 0n) return ok(null);
  const monthsNeeded = (remaining.value.amount + average - 1n) / average;
  return ok(addJalaliMonths(today, Number(monthsNeeded)));
}

export function sumGoalTotals(
  goals: readonly Goal[],
): Result<readonly Money[]> {
  const buckets = new Map<CurrencyCode, Money[]>();
  for (const goal of goals) {
    const bucket = buckets.get(goal.target.currency) ?? [];
    bucket.push(goal.target);
    buckets.set(goal.target.currency, bucket);
  }
  const totals: Money[] = [];
  for (const [currency, values] of buckets) {
    const total = sum(values, currency);
    if (!total.ok) return total;
    totals.push(total.value);
  }
  return ok(totals);
}
