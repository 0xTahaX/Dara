import { expect, test } from "@playwright/test";

test("downloads an explicitly current-page transactions CSV", async ({
  page,
}) => {
  await page.goto("/transactions");
  const exportButton = page.getByRole("button", {
    name: "خروجی CSV این صفحه",
  });
  await expect(exportButton).toBeEnabled();
  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("dara-transactions-page.csv");
});
