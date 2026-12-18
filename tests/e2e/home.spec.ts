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
  ["یادداشت‌ها و اعلان‌ها", "/notes"],
] as const;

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
  }
});

test("mobile navigation opens as a sheet and closes after navigation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/dashboard");

  await page.getByRole("button", { name: "باز کردن منوی اصلی" }).click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(
    drawer.getByRole("button", {
      name: /جمع کردن نوار کناری|باز کردن نوار کناری/,
    }),
  ).toHaveCount(0);
  await drawer.getByRole("link", { name: "حساب‌ها" }).click();

  await expect(page).toHaveURL(/\/accounts$/);
  await expect(
    page.getByRole("heading", { name: "حساب‌ها", level: 1 }),
  ).toBeVisible();
  await expect(drawer).toBeHidden();
});

test("admin stays hidden and its reserved route returns 404", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("navigation", { name: "ناوبری اصلی" }).getByRole("link", {
      name: "پنل مدیریت",
    }),
  ).toHaveCount(0);

  const response = await page.goto("/admin");
  expect(response?.status()).toBe(404);
  await expect(page.getByText("این صفحه در حال ساخت است")).toHaveCount(0);
});
