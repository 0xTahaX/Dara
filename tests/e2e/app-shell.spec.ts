import { expect, test } from "@playwright/test";

test("desktop sidebar collapse is accessible and persists after reload", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/dashboard");

  const collapseButton = page.getByRole("button", {
    name: "جمع کردن نوار کناری",
  });
  await expect(collapseButton).toHaveAttribute("aria-expanded", "true");
  await expect(collapseButton).toHaveAttribute(
    "aria-controls",
    "primary-navigation",
  );
  await collapseButton.click();

  const expandButton = page.getByRole("button", {
    name: "باز کردن نوار کناری",
  });
  await expect(expandButton).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByRole("link", { name: "تراکنش‌ها" })).toBeVisible();
  await page.getByRole("link", { name: "تراکنش‌ها" }).hover();
  await expect(page.getByRole("tooltip")).toHaveText("تراکنش‌ها");

  await page.reload();
  await expect(
    page.getByRole("button", { name: "باز کردن نوار کناری" }),
  ).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => document.cookie)).toContain(
    "dara-sidebar-collapsed=true",
  );
});

test("sidebar user menu works by keyboard and contains profile, theme and sign out", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const trigger = page.getByRole("button", { name: /منوی کاربر/ });
  await trigger.focus();
  await page.keyboard.press("Enter");

  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "پروفایل" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /پوسته/ })).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "خروج از حساب" }),
  ).toBeVisible();

  const startsDark = await page
    .locator("html")
    .evaluate((element) => element.classList.contains("dark"));
  await menu.getByRole("menuitem", { name: /پوسته/ }).click();
  await expect(page.locator("html")).toHaveClass(startsDark ? /light/ : /dark/);

  await trigger.focus();
  await page.keyboard.press("Enter");
  await page
    .getByRole("menu")
    .getByRole("menuitem", { name: "پروفایل" })
    .click();
  await expect(page).toHaveURL(/\/profile$/);
  await expect(
    page.getByRole("heading", { name: "پروفایل کاربر", level: 1 }),
  ).toBeVisible();
});

test("brand logo links to dashboard on desktop and mobile, search is clearly unavailable", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/accounts");
  await page.getByRole("link", { name: "رفتن به داشبورد" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const search = page.getByRole("button", {
    name: "جستجوی سراسری، هنوز فعال نیست",
  });
  await expect(search).toBeDisabled();
  await expect(search).toHaveAttribute("title", "جستجوی سراسری هنوز فعال نیست");

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/accounts");
  await expect(
    page.getByRole("link", { name: "رفتن به داشبورد" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "رفتن به داشبورد" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
