import { expect, test, type Page } from "@playwright/test";

const themes = ["light", "dark"] as const;
const viewports = [
  { width: 1280, height: 900 },
  { width: 375, height: 812 },
] as const;

async function setTheme(page: Page, theme: "light" | "dark") {
  await page.addInitScript((selectedTheme: string) => {
    window.localStorage.setItem("theme", selectedTheme);
  }, theme);
}

for (const theme of themes) {
  for (const viewport of viewports) {
    test(`calendar stays in view: ${theme}, ${viewport.width}px`, async ({
      page,
    }, testInfo) => {
      await page.setViewportSize(viewport);
      await setTheme(page, theme);
      await page.goto("/transactions");
      await expect(
        page.getByRole("heading", { name: "تراکنش‌ها", level: 1 }),
      ).toBeVisible();

      const trigger = page.getByRole("button", {
        name: "بازهٔ تاریخ تراکنش‌ها",
      });
      await trigger.scrollIntoViewIfNeeded();
      await trigger.click();
      const dialog = page.getByRole("dialog", {
        name: "بازهٔ تاریخ تراکنش‌ها",
      });
      await expect(dialog).toBeVisible();

      const dimensions = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(dimensions.scrollWidth).toBeLessThanOrEqual(
        dimensions.clientWidth,
      );

      const panel = page.locator(
        viewport.width < 1024
          ? '[data-slot="sheet-content"]'
          : "[data-date-picker-panel]",
      );
      await expect(panel).toBeVisible();
      const bounds = await panel.boundingBox();
      expect(bounds).not.toBeNull();
      expect(bounds!.x).toBeGreaterThanOrEqual(0);
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(viewport.width);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(viewport.height);

      await page.screenshot({
        path: testInfo.outputPath(`calendar-${theme}-${viewport.width}.png`),
        fullPage: true,
      });
    });
  }
}

test("transaction dialog accepts a picked date and submits the valid ISO value", async ({
  page,
}) => {
  await page.goto("/transactions");
  await page.getByRole("button", { name: "ثبت تراکنش جدید" }).click();
  const dialog = page.getByRole("dialog", { name: "ثبت تراکنش جدید" });
  await expect(dialog).toBeVisible();

  await dialog.getByLabel("شرح").fill("خرید روزانه");
  await dialog.getByLabel("مبلغ").fill("150000");
  await dialog.getByRole("combobox", { name: "دسته‌بندی" }).click();
  await page.getByRole("option", { name: "خرید روزانه" }).click();
  await dialog.getByRole("combobox", { name: "حساب" }).click();
  await page.getByRole("option", { name: "حساب بانکی ملی" }).click();

  const dateTrigger = dialog.getByRole("button", { name: "تاریخ تراکنش" });
  await dateTrigger.click();
  await page.getByRole("button", { name: "امروز" }).click();
  await expect(dialog).toBeVisible();
  await expect(dateTrigger).not.toHaveText("انتخاب تاریخ");

  await dialog.getByRole("button", { name: "ثبت نمایشی" }).click();
  await expect(dialog.getByLabel("شرح")).toHaveValue("");
  await expect(dateTrigger).toHaveText("انتخاب تاریخ");
  await expect(dialog.getByRole("alert")).toHaveCount(0);
});

test("touch can open and choose a transaction date on a phone", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  await page.goto("/transactions");
  await page.getByRole("button", { name: "ثبت تراکنش جدید" }).tap({
    timeout: 8_000,
  });
  const dialog = page.getByRole("dialog", { name: "ثبت تراکنش جدید" });
  await expect(dialog).toBeVisible({ timeout: 8_000 });

  const dateTrigger = page.locator("#transaction-date");
  await expect(dateTrigger).toHaveCount(1, { timeout: 8_000 });
  const triggerBounds = await dateTrigger.boundingBox();
  expect(triggerBounds).not.toBeNull();
  const triggerHit = await dateTrigger.evaluate((element) => {
    const bounds = element.getBoundingClientRect();
    return {
      bounds: {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      },
      hit: document
        .elementFromPoint(
          bounds.x + bounds.width / 2,
          bounds.y + bounds.height / 2,
        )
        ?.outerHTML.slice(0, 240),
      expanded: element.getAttribute("aria-expanded"),
      viewport: { width: innerWidth, height: innerHeight },
    };
  });
  console.log(`TOUCH_HIT ${JSON.stringify(triggerHit)}`);
  await page.touchscreen.tap(
    triggerBounds!.x + triggerBounds!.width / 2,
    triggerBounds!.y + triggerBounds!.height / 2,
  );
  await expect(page.getByRole("grid")).toBeVisible({ timeout: 8_000 });
  const todayButton = page.getByRole("button", { name: "امروز" });
  const todayBounds = await todayButton.boundingBox();
  expect(todayBounds).not.toBeNull();
  await page.touchscreen.tap(
    todayBounds!.x + todayBounds!.width / 2,
    todayBounds!.y + todayBounds!.height / 2,
  );
  await expect(dialog).toBeVisible({ timeout: 8_000 });
  await expect(dateTrigger).not.toHaveText("انتخاب تاریخ", { timeout: 8_000 });
  await context.close();
});

test("transaction range presets and custom selection update the displayed range", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto("/transactions");
  const trigger = page.getByRole("button", {
    name: "بازهٔ تاریخ تراکنش‌ها",
  });

  await trigger.click();
  await page.getByRole("button", { name: "۷ روز اخیر" }).click();
  await expect(trigger).toContainText("از");
  await expect(trigger).toContainText("تا");
  await expect(trigger).toContainText(/[۰-۹]/);

  await trigger.click();
  const dayButtons = page.locator(
    '[data-date-picker-panel] [role="gridcell"][aria-selected="false"]:not([aria-disabled="true"])',
  );
  const firstDay = dayButtons.first();
  const secondDay = dayButtons.nth(1);
  await firstDay.click();
  await secondDay.click();
  await expect(trigger).toContainText("از");
  await expect(trigger).toContainText("تا");
  await expect(trigger).toContainText(/[۰-۹]/);
});
