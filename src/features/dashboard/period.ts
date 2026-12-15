import { getRecentJalaliMonthKeys } from "@/features/transactions/selectors";
import { getJalaliDateKey, getJalaliMonthKey } from "@/lib/format/dates";
import { isIsoDate } from "@/lib/format/jalali-date";

export type DashboardPeriod = { startDate: string; endDate: string };

export type DashboardPeriods = {
  currentMonth: DashboardPeriod;
  trailingYear: DashboardPeriod;
  monthKeys: string[];
};

// Builds dashboard Jalali ranges from one explicit Tehran-derived date.
export function getDashboardPeriods(today: string): DashboardPeriods {
  if (!isIsoDate(today))
    throw new RangeError("Today must be a valid ISO date.");
  const todayJalali = getJalaliDateKey(today);
  const monthKey = getJalaliMonthKey(today);
  const monthKeys = getRecentJalaliMonthKeys(monthKey, 12);
  return {
    currentMonth: { startDate: `${monthKey}-01`, endDate: todayJalali },
    trailingYear: { startDate: `${monthKeys[0]}-01`, endDate: todayJalali },
    monthKeys,
  };
}
