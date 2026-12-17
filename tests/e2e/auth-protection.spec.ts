import { expect, test } from "@playwright/test";

test("unauthenticated app routes redirect to login with a safe next path", async ({
  page,
}) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login\?next=/);
  await expect(
    page.getByRole("heading", { name: "ورود به دارا" }),
  ).toBeVisible();
  await page.goto("/");
  await expect(page).toHaveURL("http://127.0.0.1:3000/login");
});

test("auth routes render with a clear missing configuration notice", async ({
  page,
}) => {
  for (const [path, heading] of [
    ["/login", "ورود به دارا"],
    ["/signup", "ساخت حساب دارا"],
    ["/forgot-password", "بازیابی رمز عبور"],
    ["/reset-password", "رمز عبور جدید"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    await expect(
      page.getByText("احراز هویت هنوز پیکربندی نشده است."),
    ).toBeVisible();
  }
});

test("server validation is accessible and signup shows its confirmation-independent errors", async ({
  page,
}) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "ساخت حساب" }).click();
  await expect(
    page.getByText("نام و نام خانوادگی را وارد کنید."),
  ).toBeVisible();
  await expect(page.getByLabel("نام و نام خانوادگی")).toBeFocused();
});

test("auth layout has no horizontal overflow at 375px and captures light/dark states", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  for (const theme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme: theme as "light" | "dark" });
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "ورود به دارا" }),
    ).toBeVisible();
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      page: document.documentElement.scrollWidth,
    }));
    expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport);
    await page.screenshot({
      path: `test-results/auth-${theme}-375.png`,
      fullPage: true,
    });
  }
});

test("security headers are present on public app responses", async ({
  page,
}) => {
  const response = await page.goto("/login");
  expect(response).not.toBeNull();
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  expect(headers["strict-transport-security"]).toContain("max-age=63072000");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(headers["permissions-policy"]).toContain("camera=()");
  expect(headers["x-content-type-options"]).toBe("nosniff");
});

test("internal design-system route is removed", async ({ page }) => {
  const response = await page.goto("/design-system");
  expect(response?.status()).toBe(404);
});
