import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MoneyText } from "@/features/shared/money-text";
import { formatJalaliDate, formatJalaliYear } from "@/lib/format/dates";
import { formatNumberFa, formatToman } from "@/lib/format/numbers";

describe("Persian display formatters", () => {
  it("groups safe integers and uses Persian digits", () => {
    expect(formatNumberFa(1_234_567)).toBe("۱٬۲۳۴٬۵۶۷");
  });

  it("preserves precision for large integer strings and bigint values", () => {
    expect(formatNumberFa("98765432101234567890")).toBe(
      "۹۸٬۷۶۵٬۴۳۲٬۱۰۱٬۲۳۴٬۵۶۷٬۸۹۰",
    );
    expect(formatNumberFa(12345678901234567890n)).toBe(
      "۱۲٬۳۴۵٬۶۷۸٬۹۰۱٬۲۳۴٬۵۶۷٬۸۹۰",
    );
  });

  it("formats positive, zero, and negative Toman values with an LTR minus sign", () => {
    expect(formatToman(8_000_000)).toBe("۸٬۰۰۰٬۰۰۰ تومان");
    expect(formatToman(0)).toBe("۰ تومان");
    expect(formatToman(-8_000_000)).toBe("−۸٬۰۰۰٬۰۰۰ تومان");

    const markup = renderToStaticMarkup(
      createElement(MoneyText, {
        value: { amount: -8_000_000, currency: "IRT" },
      }),
    );
    expect(markup).toContain('<bdi dir="ltr"');
    expect(markup).toContain("−۸٬۰۰۰٬۰۰۰");
  });

  it("formats currency minor units exactly without implying a Toman total", () => {
    const markup = renderToStaticMarkup(
      createElement(MoneyText, { value: { amount: -1234, currency: "USD" } }),
    );
    expect(markup).toContain("−۱۲٫۳۴");
    expect(markup).toContain("USD");
    expect(markup).not.toContain("تومان");
  });

  it("appends the toman unit without modifying a positive value", () => {
    expect(formatToman("2500000")).toBe("۲٬۵۰۰٬۰۰۰ تومان");
  });

  it("formats a Gregorian Date in the Jalali calendar", () => {
    expect(formatJalaliDate(new Date(2024, 2, 20), "short")).toBe("۱۴۰۳/۰۱/۰۱");
  });

  it("formats Jalali years without thousands separators", () => {
    expect(formatJalaliYear(1405)).toBe("۱۴۰۵");
    expect(formatJalaliYear("1405")).not.toMatch(/[٬,]/);
  });

  it("rejects unsafe integer numbers instead of showing rounded values", () => {
    expect(() => formatNumberFa(Number.MAX_SAFE_INTEGER + 1)).toThrow(
      RangeError,
    );
  });
});
