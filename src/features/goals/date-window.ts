import { getJalaliRangePreset } from "@/lib/format/jalali-date";

// Supplies the inclusive Jalali month-to-date window used by the goals RPC.
export function getGoalMonthWindow(today: string) {
  return getJalaliRangePreset("this-month", today);
}
