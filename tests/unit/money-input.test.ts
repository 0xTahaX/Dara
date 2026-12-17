import { describe, expect, it } from "vitest";
import {
  countMoneyDigits,
  formatMoneyInput,
  formatMoneyShort,
  getMoneyCaretPosition,
  normalizeMoneyDigits,
  parseMoneyInput,
} from "@/lib/format/money-input";

describe("money input formatting", () => {
  it("normalizes Persian, Arabic-Indic, and Latin digits", () => {
    expect(normalizeMoneyDigits("۱۲۳ ٤٥٦ 789")).toBe("123 456 789");
    expect(parseMoneyInput("۱۲۳٬٤٥٦ تومان")).toBe(123456);
  });

  it("handles empty, zero, grouped, pasted, and large integer values", () => {
    expect(parseMoneyInput("")).toBeUndefined();
    expect(parseMoneyInput("تومان —")).toBeUndefined();
    expect(parseMoneyInput("۰")).toBe(0);
    expect(parseMoneyInput("50,000 تومان")).toBe(50000);
    expect(formatMoneyInput(50000)).toBe("۵۰٬۰۰۰");
    expect(formatMoneyInput(0)).toBe("۰");
    const large = 9_007_199_254_740_993n;
    expect(parseMoneyInput("9,007,199,254,740,993")).toBe(large);
    expect(formatMoneyInput(large)).toBe("۹٬۰۰۷٬۱۹۹٬۲۵۴٬۷۴۰٬۹۹۳");
    expect(formatMoneyInput(undefined)).toBe("");
  });

  it("formats readable helper amounts and restores a digit-based caret", () => {
    expect(formatMoneyShort(50000)).toBe("۵۰ هزار تومان");
    expect(formatMoneyShort(1_200_000)).toBe("۱٫۲ میلیون تومان");
    expect(countMoneyDigits("۱۲٬۳٤x")).toBe(4);
    expect(getMoneyCaretPosition("۱۲٬۳۴۵", 3)).toBe(4);
  });
});
