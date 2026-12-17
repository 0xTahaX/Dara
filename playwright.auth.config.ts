import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/auth-protection.spec.ts",
  fullyParallel: true,
  reporter: [["list"]],
  outputDir: "test-results/auth-protection",
  use: {
    baseURL: "http://127.0.0.1:3000",
    ...devices["Desktop Chrome"],
  },
  webServer: {
    command: "corepack pnpm start --hostname 0.0.0.0",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    env: { E2E_AUTH_BYPASS: "false" },
  },
});
