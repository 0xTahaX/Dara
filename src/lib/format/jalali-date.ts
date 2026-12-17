import { format, getDay, getDaysInMonth, newDate } from "date-fns-jalali";
import { faIR } from "date-fns-jalali/locale";
import { getTodayIso } from "@/lib/format/today";

export type IsoDateRange = { from?: string; to?: string };
export type JalaliRangePreset =
  | "today"
  | "last-7-days"
  | "this-month"
  | "previous-month"
  | "last-3-months"
  | "this-year";

const persianDigits = "۰۱۲۳۴۵۶۷۸۹";
const jalaliMonths = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
] as const;

export type JalaliParts = { year: number; month: number; day: number };

// Parses strict Gregorian date-only strings at local noon to avoid UTC day shifts.
export function parseIsoDate(value: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const date = new Date(0);
  date.setFullYear(year, month - 1, day);
  date.setHours(12, 0, 0, 0);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return undefined;
  }
  return date;
}

export function isIsoDate(value: string): boolean {
  return Boolean(parseIsoDate(value));
}

export function isIsoDateWithinBounds(
  value: string,
  min?: string,
  max?: string,
): boolean {
  return isIsoDate(value) && (!min || value >= min) && (!max || value <= max);
}

// Converts a local Gregorian calendar date to its canonical ISO date-only key.
export function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// Deprecated compatibility export; date-only business rules use Tehran time.
export function getTodayIsoDate(now?: Date): string {
  return now ? getTodayIso(now) : getTodayIso();
}

export function isoToJalaliParts(value: string): JalaliParts {
  const date = parseIsoDate(value);
  if (!date) throw new RangeError("ISO date is invalid.");
  const [year, month, day] = format(date, "yyyy-MM-dd").split("-").map(Number);
  return { year, month, day };
}

export function jalaliToIsoDate(parts: JalaliParts): string {
  const { year, month, day } = parts;
  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 1 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > getJalaliMonthLength(year, month)
  ) {
    throw new RangeError("Jalali date is invalid.");
  }
  const date = newDate(year, month - 1, day, 12);
  return toIsoDate(date);
}

export function getJalaliMonthLength(year: number, month: number): number {
  if (
    !Number.isInteger(year) ||
    year < 1 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new RangeError("Jalali month is invalid.");
  }
  return getDaysInMonth(newDate(year, month - 1, 1, 12));
}

export function getJalaliMonthName(month: number): string {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError("Jalali month is invalid.");
  }
  return jalaliMonths[month - 1];
}

export function formatIsoDateJalali(
  value: string,
  withWeekday = false,
): string {
  const date = parseIsoDate(value);
  if (!date) throw new RangeError("ISO date is invalid.");
  return localizeDateDigits(
    format(date, withWeekday ? "EEEE d MMMM yyyy" : "yyyy/MM/dd", {
      locale: faIR,
    }),
  );
}

export function getIsoDateWeekday(value: string): number {
  const date = parseIsoDate(value);
  if (!date) throw new RangeError("ISO date is invalid.");
  return getDay(date);
}

function shiftJalaliMonth(year: number, month: number, offset: number) {
  const index = year * 12 + month - 1 + offset;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

// Returns inclusive ISO Gregorian date bounds for the requested Jalali preset.
export function getJalaliRangePreset(
  preset: JalaliRangePreset,
  today = getTodayIso(),
): Required<IsoDateRange> {
  const { year, month } = isoToJalaliParts(today);
  const firstOfCurrentMonth = jalaliToIsoDate({ year, month, day: 1 });
  const lastOfCurrentMonth = jalaliToIsoDate({
    year,
    month,
    day: getJalaliMonthLength(year, month),
  });
  const monthBefore = shiftJalaliMonth(year, month, -1);
  const firstOfPreviousMonth = jalaliToIsoDate({
    ...monthBefore,
    day: 1,
  });
  const lastOfPreviousMonth = jalaliToIsoDate({
    ...monthBefore,
    day: getJalaliMonthLength(monthBefore.year, monthBefore.month),
  });

  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "last-7-days":
      return { from: addIsoDays(today, -6), to: today };
    case "this-month":
      return { from: firstOfCurrentMonth, to: today };
    case "previous-month":
      return { from: firstOfPreviousMonth, to: lastOfPreviousMonth };
    case "last-3-months": {
      const twoMonthsBefore = shiftJalaliMonth(year, month, -2);
      return {
        from: jalaliToIsoDate({ ...twoMonthsBefore, day: 1 }),
        to: today,
      };
    }
    case "this-year":
      return { from: jalaliToIsoDate({ year, month: 1, day: 1 }), to: today };
    default:
      return { from: firstOfCurrentMonth, to: lastOfCurrentMonth };
  }
}

export function addIsoDays(value: string, amount: number): string {
  const date = parseIsoDate(value);
  if (!date || !Number.isInteger(amount)) {
    throw new RangeError("ISO date or day offset is invalid.");
  }
  date.setDate(date.getDate() + amount);
  return toIsoDate(date);
}

export function normalizeDateDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    const numeric = code >= 0x06f0 ? code - 0x06f0 : code - 0x0660;
    return String(numeric);
  });
}

export function localizeDateDigits(value: string): string {
  return value.replace(/\d/g, (digit) => persianDigits[Number(digit)]);
}

export function getJalaliWeekdayLabel(weekday: number): string {
  const names = ["ی", "د", "س", "چ", "پ", "ج", "ش"];
  return names[weekday];
}
