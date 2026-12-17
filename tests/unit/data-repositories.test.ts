import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { getRepositories } from "@/features/shared/data-repositories";

afterEach(() => vi.unstubAllEnvs());

describe("central data repository resolver", () => {
  it("uses the complete mock set only for the CI auth bypass", async () => {
    vi.stubEnv("E2E_AUTH_BYPASS", "true");
    vi.stubEnv("VERCEL", undefined);
    const repos = await getRepositories();
    expect(repos.isMockData).toBe(true);
    expect(repos.accounts.constructor.name).toBe("MockAccountsRepository");
    expect(repos.categories.constructor.name).toBe("MockCategoriesRepository");
    expect(repos.transactions.constructor.name).toBe(
      "MockTransactionsRepository",
    );
    expect(repos.goals.constructor.name).toBe("MockGoalsRepository");
    expect(repos.assets.constructor.name).toBe("MockAssetsRepository");
    expect(repos.installments.constructor.name).toBe(
      "MockInstallmentsRepository",
    );
    expect(repos.debts.constructor.name).toBe("MockDebtsRepository");
    expect(repos.portfolio.constructor.name).toBe("MockPortfolioRepository");
  });

  it("fails closed instead of selecting the production resolver with a bypass flag", async () => {
    vi.stubEnv("E2E_AUTH_BYPASS", "true");
    vi.stubEnv("VERCEL", "1");
    await expect(getRepositories()).rejects.toThrow(
      "E2E_AUTH_BYPASS must never be configured on Vercel.",
    );
  });
});
