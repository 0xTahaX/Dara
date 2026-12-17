import { expect, test } from "@playwright/test";

const routes = [
  {
    path: "/assets",
    title: "دارایی‌ها",
    keyElements: ["افزودن دارایی جدید", "ارزش کل دارایی‌ها", "ترکیب دارایی‌ها"],
  },
  {
    path: "/portfolio",
    title: "پورتفولیو معاملاتی",
    keyElements: [
      "سود و زیان محقق‌شده",
      "ترکیب موقعیت‌های باز",
      "معاملات اخیر",
    ],
  },
  {
    path: "/debts",
    title: "بدهی‌ها",
    keyElements: ["افزودن بدهی/طلب", "بدهی من", "طلب من"],
  },
  {
    path: "/profile",
    title: "پروفایل کاربر",
    keyElements: ["اطلاعات شخصی", "ترجیحات", "امنیت"],
  },
] as const;

for (const route of routes) {
  test(`${route.path} renders at phone width without console errors or horizontal overflow`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => consoleErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text());
    });

    await page.goto(route.path);
    await expect(
      page.getByRole("heading", { name: route.title, level: 1 }),
    ).toBeVisible();
    if (route.path === "/debts") {
      await expect(page.getByText(/دادهٔ? نمایشی/)).toHaveCount(0);
    } else {
      await expect(page.getByText(/دادهٔ? نمایشی/).first()).toBeVisible();
    }
    for (const label of route.keyElements) {
      await expect(
        page.getByText(label, { exact: false }).first(),
      ).toBeVisible();
    }
    const dimensions = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
    }));
    expect(dimensions.scrollWidth).toBeLessThanOrEqual(
      dimensions.viewportWidth,
    );
    expect(consoleErrors).toEqual([]);
    await page.screenshot({
      path: testInfo.outputPath(`${route.path.slice(1)}-375.png`),
      fullPage: true,
    });
  });
}
