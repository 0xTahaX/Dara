import { describe, expect, it } from "vitest";
import { formatJalaliDate } from "@/lib/format/dates";
import {
  addIsoDays,
  formatIsoDateJalali,
  getJalaliMonthLength,
  getJalaliRangePreset,
  isIsoDate,
  isIsoDateWithinBounds,
  isoToJalaliParts,
  jalaliToIsoDate,
  parseIsoDate,
  toIsoDate,
} from "@/lib/format/jalali-date";

describe("date-only Jalali conversion", () => {
  it("converts ISO Gregorian and Jalali dates through leap Esfand", () => {
    expect(isoToJalaliParts("2025-03-20")).toEqual({
      year: 1403,
      month: 12,
      day: 30,
    });
    expect(jalaliToIsoDate({ year: 1403, month: 12, day: 30 })).toBe(
      "2025-03-20",
    );
    expect(getJalaliMonthLength(1403, 12)).toBe(30);
    expect(getJalaliMonthLength(1404, 12)).toBe(29);
  });

  it("returns standard Jalali month lengths and validates impossible dates", () => {
    for (let month = 1; month <= 6; month += 1) {
      expect(getJalaliMonthLength(1404, month)).toBe(31);
    }
    for (let month = 7; month <= 11; month += 1) {
      expect(getJalaliMonthLength(1404, month)).toBe(30);
    }
    expect(isIsoDate("2024-02-29")).toBe(true);
    expect(isIsoDate("2025-02-29")).toBe(false);
    expect(
      isIsoDateWithinBounds("2025-03-20", "2025-03-20", "2025-03-21"),
    ).toBe(true);
    expect(isIsoDateWithinBounds("2025-03-19", "2025-03-20")).toBe(false);
    expect(isIsoDateWithinBounds("2025-03-22", undefined, "2025-03-21")).toBe(
      false,
    );
    expect(() => jalaliToIsoDate({ year: 1404, month: 12, day: 30 })).toThrow(
      RangeError,
    );
  });

  it("crosses Gregorian/Jalali month and year boundaries without time drift", () => {
    expect(jalaliToIsoDate({ year: 1404, month: 1, day: 1 })).toBe(
      "2025-03-21",
    );
    expect(addIsoDays("2025-03-20", 1)).toBe("2025-03-21");
    expect(addIsoDays("2025-03-01", -1)).toBe("2025-02-28");
    const local = parseIsoDate("2025-03-20");
    expect(local && toIsoDate(local)).toBe("2025-03-20");
    expect(formatJalaliDate("2025-03-20", "short")).toBe("۱۴۰۳/۱۲/۳۰");
    expect(formatIsoDateJalali("2025-03-20")).toBe("۱۴۰۳/۱۲/۳۰");
  });

  it("calculates inclusive Jalali presets at month and year boundaries", () => {
    const today = "2025-03-20";
    expect(getJalaliRangePreset("today", today)).toEqual({
      from: today,
      to: today,
    });
    expect(getJalaliRangePreset("last-7-days", today)).toEqual({
      from: "2025-03-14",
      to: today,
    });
    expect(getJalaliRangePreset("this-month", today)).toEqual({
      from: "2025-02-19",
      to: today,
    });
    expect(getJalaliRangePreset("previous-month", today)).toEqual({
      from: "2025-01-20",
      to: "2025-02-18",
    });
    expect(getJalaliRangePreset("last-3-months", today)).toEqual({
      from: "2024-12-21",
      to: today,
    });
    expect(getJalaliRangePreset("this-year", today)).toEqual({
      from: "2024-03-20",
      to: today,
    });
  });
});
