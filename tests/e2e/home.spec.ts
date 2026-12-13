import { expect, test } from "@playwright/test";

const appPages = [
  ["داشبورد", "/dashboard"],
  ["تراکنش‌ها", "/transactions"],
  ["حساب‌ها", "/accounts"],
  ["گزارش‌ها و تحلیل مالی", "/reports"],
  ["پس‌انداز و اهداف", "/goals"],
  ["اقساط خرید", "/installments"],
  ["دارایی‌ها", "/assets"],
  ["پورتفولیو معاملاتی", "/portfolio"],
  ["بدهی‌ها", "/debts"],
  ["پروفایل کاربر", "/profile"],
  ["پنل مدیریت", "/admin"],
] as const;
const placeholderPaths = new Set([
  "/assets",
  "/portfolio",
  "/debts",
  "/profile",
  "/admin",
]);

test("root redirects and app routes highlight their sidebar links", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);

  for (const [label, href] of appPages) {
    await page.goto(href);
    await expect(
      page.getByRole("heading", { name: label, level: 1 }),
    ).toBeVisible();
    await expect(
      page
        .getByRole("navigation", { name: "ناوبری اصلی" })
        .getByRole("link", { name: label }),
    ).toHaveAttribute("aria-current", "page");
    if (placeholderPaths.has(href)) {
      await expect(page.getByText("این صفحه در حال ساخت است")).toBeVisible();
    }
  }
});

test("design system remains available outside the app shell", async ({
  page,
}) => {
  await page.goto("/design-system");
  await expect(
    page.getByRole("heading", { name: "سیستم طراحی دارا" }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "ناوبری اصلی" }),
  ).toHaveCount(0);
});

test("mobile navigation opens as a sheet and closes after navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/dashboard");

  await page.getByRole("button", { name: "باز کردن منوی اصلی" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await drawer.getByRole("link", { name: "حساب‌ها" }).click();

  await expect(page).toHaveURL(/\/accounts$/);
  await expect(
    page.getByRole("heading", { name: "حساب‌ها", level: 1 }),
  ).toBeVisible();
  await expect(drawer).toBeHidden();
});
