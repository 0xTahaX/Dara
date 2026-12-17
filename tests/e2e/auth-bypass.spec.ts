import { expect, test } from "@playwright/test";

test("CI-only fake identity sends root and signed-in visitors to the app", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/dashboard$/);
  for (const path of ["/login", "/signup", "/forgot-password"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/dashboard$/);
  }
});

test("CI-only fake identity renders the authenticated shell with the fake account", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(
    page.getByRole("button", { name: /منوی کاربر: کاربر آزمایشی/ }),
  ).toBeVisible();
});
