import { describe, expect, it } from "vitest";
import { NAVIGATION_ITEMS } from "@/config/navigation";

const expectedItems = [
  ["داشبورد", "/dashboard"],
  ["تراکنش‌ها", "/transactions"],
  ["حساب‌ها", "/accounts"],
  ["گزارش‌ها و تحلیل مالی", "/reports"],
  ["پس‌انداز و اهداف", "/goals"],
  ["اقساط خرید", "/installments"],
  ["دارایی‌ها", "/assets"],
  ["پورتفولیو معاملاتی", "/portfolio"],
  ["بدهی‌ها", "/debts"],
  ["یادداشت‌ها و اعلان‌ها", "/notes"],
  ["پروفایل کاربر", "/profile"],
  ["پنل مدیریت", "/admin"],
];

describe("app navigation", () => {
  it("has unique absolute hrefs in the required menu order", () => {
    const hrefs = NAVIGATION_ITEMS.map(({ href }) => href);
    const labelsAndHrefs = NAVIGATION_ITEMS.map(({ label, href }) => [
      label,
      href,
    ]);

    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs.every((href) => href.startsWith("/"))).toBe(true);
    expect(labelsAndHrefs).toEqual(expectedItems);
  });

  it("provides a Persian label and icon for every item", () => {
    for (const item of NAVIGATION_ITEMS) {
      expect(item.label.trim()).not.toBe("");
      expect(item.icon).toBeDefined();
    }
  });
});
