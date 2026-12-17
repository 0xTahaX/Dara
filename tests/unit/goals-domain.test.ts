import { describe, expect, it } from "vitest";
import { jalaliToIsoDate } from "@/lib/format/jalali-date";
import type { Money } from "@/lib/money";
import {
  addContribution,
  createGoal,
  estimateGoalCompletion,
  getGoalCurrentAmount,
  getGoalProgressBp,
  getGoalRemaining,
  getOverallGoalProgress,
  getTotalSavedThisMonth,
  isGoalCompleted,
} from "@/features/goals/domain";

const m = (amount: bigint): Money => ({ amount, currency: "IRT" });
const base = {
  id: "goal-core",
  title: "هدف نمونه",
  target: m(300n),
  startDate: "2024-03-20",
  dueDate: "2027-03-20",
};
function value<T>(
  result: { ok: true; value: T } | { ok: false; error: unknown },
): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe("goal domain", () => {
  it("rejects zero targets and validates unique, positive, same-currency dated contributions", () => {
    expect(createGoal({ ...base, target: m(0n) })).toMatchObject({
      ok: false,
      error: { code: "INVALID_TARGET" },
    });
    const goal = value(createGoal(base));
    expect(
      addContribution(goal, { id: "zero", date: "2024-03-20", amount: m(0n) }),
    ).toMatchObject({ ok: false, error: { code: "INVALID_AMOUNT" } });
    expect(
      addContribution(goal, {
        id: "foreign",
        date: "2024-03-20",
        amount: { amount: 1n, currency: "USD" },
      }),
    ).toMatchObject({ ok: false, error: { code: "CURRENCY_MISMATCH" } });
    expect(
      addContribution(goal, {
        id: "before",
        date: "2024-03-19",
        amount: m(1n),
      }),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_CONTRIBUTION_DATE" },
    });
    const dueDay = value(
      addContribution(goal, { id: "due", date: goal.dueDate, amount: m(50n) }),
    );
    expect(
      addContribution(dueDay, { id: "due", date: goal.dueDate, amount: m(1n) }),
    ).toMatchObject({ ok: false, error: { code: "DUPLICATE_CONTRIBUTION" } });
    expect(getGoalCurrentAmount(dueDay)).toEqual({ ok: true, value: m(50n) });
  });

  it("caps overfunded progress and keeps remaining at zero", () => {
    let goal = value(createGoal(base));
    goal = value(
      addContribution(goal, { id: "a", date: "2024-03-20", amount: m(350n) }),
    );
    expect(getGoalRemaining(goal)).toEqual({ ok: true, value: m(0n) });
    expect(getGoalProgressBp(goal)).toEqual({ ok: true, value: 10_000n });
    expect(isGoalCompleted(goal)).toEqual({ ok: true, value: true });
    expect(getOverallGoalProgress([goal])).toEqual({
      ok: true,
      value: [
        {
          currency: "IRT",
          saved: m(350n),
          target: m(300n),
          percentageBp: 10_000n,
        },
      ],
    });
  });

  it("aggregates weighted goal progress per currency with integer basis points", () => {
    const first = value(createGoal({ ...base, id: "a", target: m(3n) }));
    const second = value(createGoal({ ...base, id: "b", target: m(7n) }));
    const saved = value(
      addContribution(first, { id: "save", date: "2024-04-01", amount: m(1n) }),
    );
    const totals = value(getOverallGoalProgress([saved, second]));
    expect(totals[0]?.percentageBp).toBe(1_000n);
    expect(value(getGoalProgressBp(saved))).toBe(3_333n);
  });

  it("uses Jalali month bounds for savings and estimates from preceding full months only", () => {
    const goal = value(
      createGoal({ ...base, startDate: "2024-01-01", target: m(600n) }),
    );
    const firstMonth = jalaliToIsoDate({ year: 1405, month: 7, day: 15 });
    const secondMonth = jalaliToIsoDate({ year: 1405, month: 8, day: 15 });
    const currentMonth = jalaliToIsoDate({ year: 1405, month: 9, day: 5 });
    let withSaves = value(
      addContribution(goal, { id: "m1", date: firstMonth, amount: m(100n) }),
    );
    withSaves = value(
      addContribution(withSaves, {
        id: "m2",
        date: secondMonth,
        amount: m(200n),
      }),
    );
    withSaves = value(
      addContribution(withSaves, {
        id: "current",
        date: currentMonth,
        amount: m(50n),
      }),
    );
    const today = jalaliToIsoDate({ year: 1405, month: 9, day: 20 });
    expect(value(getTotalSavedThisMonth([withSaves], today))).toEqual([m(50n)]);
    expect(value(estimateGoalCompletion(withSaves, 2, today))).toBe(
      jalaliToIsoDate({ year: 1405, month: 11, day: 20 }),
    );
    expect(estimateGoalCompletion(goal, 3, today)).toEqual({
      ok: true,
      value: null,
    });
    expect(estimateGoalCompletion(goal, 0, today)).toMatchObject({
      ok: false,
      error: { code: "INVALID_MONTH_WINDOW" },
    });
  });

  it("counts month and year boundaries through Gregorian ISO storage", () => {
    const goal = value(
      createGoal({ ...base, startDate: "2024-01-01", target: m(1_000n) }),
    );
    const esfand = jalaliToIsoDate({ year: 1404, month: 12, day: 29 });
    const farvardin = jalaliToIsoDate({ year: 1405, month: 1, day: 1 });
    const result = value(
      addContribution(
        value(
          addContribution(goal, { id: "esfand", date: esfand, amount: m(5n) }),
        ),
        { id: "farvardin", date: farvardin, amount: m(7n) },
      ),
    );
    expect(value(getTotalSavedThisMonth([result], farvardin))).toEqual([m(7n)]);
  });
});
