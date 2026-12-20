import { expect, test } from "@playwright/test";

test("desktop hamburger collapses and restores sidebar accessibly, with cookie persistence and Ctrl+B", async ({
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

  await page.keyboard.press("Control+b");
  await expect(
    page.getByRole("button", { name: "جمع کردن نوار کناری" }),
  ).toHaveAttribute("aria-expanded", "true");
});

test("mobile hamburger opens a drawer that closes with Escape and outside click", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/dashboard");
  const trigger = page.getByRole("button", { name: "باز کردن منوی اصلی" });
  await expect(trigger).toHaveAttribute("aria-expanded", "false");
  await expect(trigger).toHaveAttribute("aria-controls", "primary-navigation");

  await trigger.click();
  await expect(
    page.getByRole("navigation", { name: "ناوبری اصلی" }).last(),
  ).toBeVisible();
  await expect(page.locator("[data-mobile-menu-trigger]")).toHaveAttribute(
    "aria-expanded",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: "باز کردن منوی اصلی" }),
  ).toHaveAttribute("aria-expanded", "false");

  await page.getByRole("button", { name: "باز کردن منوی اصلی" }).click();
  await page.locator("body").click({ position: { x: 8, y: 400 } });
  await expect(
    page.getByRole("button", { name: "باز کردن منوی اصلی" }),
  ).toHaveAttribute("aria-expanded", "false");
});

test("avatar menu works by keyboard and contains profile, theme, version and sign out", async ({
  page,
}) => {
  await page.goto("/dashboard");
  const trigger = page.getByRole("button", { name: /منوی کاربر/ });
  await trigger.focus();
  await page.keyboard.press("Enter");

  const menu = page.getByRole("menu");
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: "پروفایل" })).toBeVisible();
  await expect(menu.getByRole("menuitem", { name: /حالت/ })).toBeVisible();
  await expect(menu.getByText(/^نسخه /)).toBeVisible();
  await expect(
    menu.getByRole("menuitem", { name: "خروج از حساب" }),
  ).toBeVisible();

  const startsDark = await page
    .locator("html")
    .evaluate((element) => element.classList.contains("dark"));
  await menu.getByRole("menuitem", { name: /حالت/ }).click();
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

test("brand logo, global search, and quick transaction work at desktop and 375px", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/accounts");
  await page.getByRole("link", { name: /رفتن به داشبورد/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  const search = page.getByRole("button", { name: "جستجوی سراسری" });
  await expect(search).toBeEnabled();
  await search.click();
  const query = page.getByRole("textbox", { name: "عبارت جستجو" });
  await query.fill("حساب");
  await expect(page.getByRole("link", { name: "حساب‌ها" })).toBeVisible();
  await query.fill("خانه");
  await page.getByRole("button", { name: "جستجو" }).click();
  await expect(
    page
      .getByRole("dialog")
      .getByRole("link", { name: /اجاره خانه/ })
      .first(),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await search.click();
  await page.getByRole("button", { name: /ثبت تراکنش جدید/ }).click();
  await expect(page).toHaveURL(/\/transactions\?quick=create$/);
  await expect(
    page.getByRole("dialog").getByRole("heading", { name: "ثبت تراکنش جدید" }),
  ).toBeVisible();

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/accounts");
  const mobileSearch = page.getByRole("button", { name: "جستجوی سراسری" });
  await mobileSearch.click();
  const searchDialog = page.getByRole("dialog");
  await expect(searchDialog).toBeVisible();
  const dialogBounds = await searchDialog.boundingBox();
  expect(dialogBounds?.x).toBeGreaterThanOrEqual(0);
  expect(
    (dialogBounds?.x ?? 0) + (dialogBounds?.width ?? 0),
  ).toBeLessThanOrEqual(375);
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("link", { name: /رفتن به داشبورد/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /رفتن به داشبورد/ }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
