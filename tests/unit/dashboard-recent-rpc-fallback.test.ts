import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  getUser: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));

import { getRepositories } from "@/features/shared/data-repositories";

const accountId = "11111111-1111-4111-8111-111111111111";

function transactionRow(index: number) {
  return {
    id: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
    type: "income",
    status: "active",
    transaction_date: `2026-12-${String(index).padStart(2, "0")}`,
    amount_minor: "100",
    currency_code: "IRT",
    description: `تراکنش ${index}`,
    account_id: accountId,
    category_id: null,
    from_account_id: null,
    to_account_id: null,
    voided_at: null,
    void_reason: null,
    created_at: `2026-12-${String(index).padStart(2, "0")}T10:00:00Z`,
    updated_at: `2026-12-${String(index).padStart(2, "0")}T10:00:00Z`,
    replaces_transaction_id: null,
    replaced_by_transaction_id: null,
  };
}

beforeEach(() => {
  vi.stubEnv("E2E_AUTH_BYPASS", "false");
  vi.stubEnv("VERCEL", undefined);
  mocks.getUser.mockResolvedValue({
    data: { user: { id: "signed-in-user" } },
    error: null,
  });
  mocks.from.mockImplementation(() => ({
    select: vi.fn().mockResolvedValue({ data: [], error: null }),
  }));
  mocks.createSupabaseServerClient.mockResolvedValue({
    auth: { getUser: mocks.getUser },
    from: mocks.from,
    rpc: mocks.rpc,
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("dashboard recent-transactions RPC rollout fallback", () => {
  it("uses the existing ledger read and still returns only the five newest rows if the RPC is not deployed", async () => {
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "get_recent_transactions")
        return {
          data: null,
          error: { code: "PGRST202", message: "function not found" },
        };
      if (name === "get_transactions")
        return {
          data: Array.from({ length: 6 }, (_, i) => transactionRow(i + 1)),
          error: null,
        };
      return { data: null, error: { code: "unexpected", message: name } };
    });

    const repositories = await getRepositories();
    const recent = await repositories.transactions.recent();

    expect(recent.map((row) => row.description)).toEqual([
      "تراکنش 6",
      "تراکنش 5",
      "تراکنش 4",
      "تراکنش 3",
      "تراکنش 2",
    ]);
    expect(mocks.rpc).toHaveBeenNthCalledWith(1, "get_recent_transactions");
    expect(mocks.rpc).toHaveBeenNthCalledWith(2, "get_transactions", {
      p_from_date: null,
      p_to_date: null,
    });
  });

  it("does not hide authorization or database errors behind the compatibility fallback", async () => {
    mocks.rpc.mockResolvedValue({
      data: null,
      error: { code: "42501", message: "permission denied" },
    });

    const repositories = await getRepositories();

    await expect(repositories.transactions.recent()).rejects.toThrow(
      "خواندن تراکنش‌های اخیر انجام نشد.",
    );
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
});
