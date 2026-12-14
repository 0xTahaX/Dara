import { z } from "zod";
import { jalaliMonthRange } from "@/features/shared/ledger-adapter";
import { isIsoDate } from "@/lib/format/jalali-date";
import { getJalaliMonthKey } from "@/lib/format/dates";
import { getRecentJalaliMonthKeys } from "@/features/transactions/selectors";

export const reportPeriods = ["1m", "3m", "6m", "12m"] as const;
export type ReportPeriod = (typeof reportPeriods)[number];

const reportPeriodSchema = z.enum(reportPeriods);
const DEFAULT_PERIOD: ReportPeriod = "3m";

export type ReportMonthRange = {
  month: string;
  from: string;
  to: string;
};

export type ReportPeriodBounds = {
  period: ReportPeriod;
  from: string;
  to: string;
  months: ReportMonthRange[];
};

// Parses URL state strictly and falls back to the default without throwing.
export function parseReportPeriod(
  value: string | string[] | undefined,
): ReportPeriod {
  if (typeof value !== "string") return DEFAULT_PERIOD;
  const parsed = reportPeriodSchema.safeParse(value);
  return parsed.success ? parsed.data : DEFAULT_PERIOD;
}

// Builds inclusive ISO ranges from complete Jalali month boundaries and explicit today.
export function getReportPeriodBounds(
  period: ReportPeriod,
  today: string,
): ReportPeriodBounds {
  if (!isIsoDate(today))
    throw new RangeError("Today must be a valid ISO date.");
  const count = Number(period.slice(0, -1));
  const currentMonth = getJalaliMonthKey(today);
  const monthKeys = getRecentJalaliMonthKeys(currentMonth, count);
  const months = monthKeys.map((monthKey) => {
    const range = jalaliMonthRange(monthKey);
    return {
      month: monthKey,
      from: range.from,
      to: monthKey === currentMonth ? today : range.to,
    };
  });
  const firstMonth = months[0];
  if (!firstMonth) throw new RangeError("Report period has no months.");

  return { period, from: firstMonth.from, to: today, months };
}
