import { expect, test } from "@playwright/test";

test("notes and notifications route renders searchable notes and reminder preferences", async ({
  page,
}) => {
  await page.goto("/notes");
  await expect(
    page.getByRole("heading", { name: "یادداشت‌ها و اعلان‌ها" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "یادداشت تازه" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "اعلان‌های درون‌برنامه‌ای" }),
  ).toBeVisible();
  await expect(
    page.getByRole("searchbox", { name: "جستجو در یادداشت‌ها" }),
  ).toBeVisible();
  await expect(
    page
      .locator("label")
      .filter({ hasText: "یادآوری قسط، چند روز پیش از سررسید؟" })
      .getByRole("spinbutton"),
  ).toBeVisible();
  await expect(page.locator('header a[href="/notes"]')).toHaveAttribute(
    "href",
    "/notes",
  );
});
