import { expect, test } from "@playwright/test";

test("reports use shareable period state and fit a 375px viewport", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/reports?period=3m");
  await expect(
    page.getByRole("heading", { name: "گزارش‌ها و تحلیل مالی", level: 1 }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "۳ ماه" })).toHaveAttribute(
    "data-state",
    "active",
  );
  await expect(
    page.getByRole("heading", { name: "وضعیت اهداف" }),
  ).toBeVisible();
  await expect(page.getByText("لپ‌تاپ جدید")).toBeVisible();
  await expect(page.getByText("نمونه")).toHaveCount(0);
  await page.getByRole("button", { name: "سالانه" }).click();
  await expect(page).toHaveURL(/period=12m/);

  const dimensions = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    viewportWidth: document.documentElement.clientWidth,
  }));
  expect(dimensions.scrollWidth).toBeLessThanOrEqual(dimensions.viewportWidth);
  expect(pageErrors).toEqual([]);
});
