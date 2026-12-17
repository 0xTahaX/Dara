import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const routes = [
  "/dashboard",
  "/accounts",
  "/transactions",
  "/reports",
  "/installments",
  "/goals",
  "/debts",
  "/assets",
  "/portfolio",
  "/notes",
  "/profile",
  "/admin",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/auth/callback-error",
];

for (const colorScheme of ["light", "dark"] as const) {
  for (const route of routes) {
    test(`axe serious/critical audit: ${route} (${colorScheme})`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme });
      const response = await page.goto(route);
      expect(response, `Expected a response for ${route}`).not.toBeNull();
      const results = await new AxeBuilder({ page }).analyze();
      const failures = results.violations
        .filter(
          (violation) =>
            violation.impact === "serious" || violation.impact === "critical",
        )
        .map(({ id, impact, help }) => `${impact} ${id} — ${help}`);
      expect(
        failures,
        `${colorScheme} accessibility issues on ${route}`,
      ).toEqual([]);
    });
  }
}
