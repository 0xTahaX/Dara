import { describe, expect, it } from "vitest";
import { getGoalMonthWindow } from "@/features/goals/date-window";
import { getTodayIso } from "@/lib/format/today";
import { isoToJalaliParts, jalaliToIsoDate } from "@/lib/format/jalali-date";

describe("goal Jalali date windows", () => {
  it("uses the supplied date as an inclusive Jalali month-to-date range", () => {
    const window = getGoalMonthWindow("2026-12-15");
    const parts = isoToJalaliParts("2026-12-15");
    expect(window.to).toBe("2026-12-15");
    expect(window.from).toBe(jalaliToIsoDate({ year: parts.year, month: parts.month, day: 1 }));
  });

  it("changes month/year at Tehran midnight, including the Nowruz boundary", () => {
    const beforeMidnight = getTodayIso(new Date("2025-03-20T20:29:00.000Z"));
    const afterMidnight = getTodayIso(new Date("2025-03-20T20:31:00.000Z"));
    expect(beforeMidnight).toBe("2025-03-20");
    expect(afterMidnight).toBe("2025-03-21");
    const before = isoToJalaliParts(beforeMidnight);
    const after = isoToJalaliParts(afterMidnight);
    expect([before.year, before.month]).toEqual([1403, 12]);
    expect([after.year, after.month]).toEqual([1404, 1]);
    expect(getGoalMonthWindow(beforeMidnight).from).toBe("2025-02-19");
    expect(getGoalMonthWindow(afterMidnight).from).toBe("2025-03-21");
  });
});
