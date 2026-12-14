import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  rpc: vi.fn(),
  getUser: vi.fn(),
  order: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));
import { SupabaseInstallmentsRepository } from "@/features/installments/supabase-repository";

function installClient() {
  mocks.createSupabaseServerClient.mockResolvedValue({
    auth: { getUser: mocks.getUser },
    rpc: mocks.rpc,
    from: vi.fn(() => ({
      select: vi.fn(() => ({ order: mocks.order })),
    })),
  });
  mocks.getUser.mockResolvedValue({
    data: { user: { id: "verified-session" } },
    error: null,
  });
}

describe("SupabaseInstallmentsRepository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    installClient();
    mocks.order.mockResolvedValue({ data: [], error: null });
  });

  it("uses the session and validates both Phase 9-A read RPC responses", async () => {
    mocks.rpc.mockImplementation(async (name: string) => {
      if (name === "get_installment_plans") return { data: [], error: null };
      if (name === "get_installments_due") return { data: [], error: null };
      return { data: null, error: { message: "unexpected RPC" } };
    });
    const snapshot = await new SupabaseInstallmentsRepository().load(
      "2026-12-31",
    );
    expect(snapshot).toEqual({
      plans: [],
      installments: [],
      payments: [],
      accounts: [],
    });
    expect(mocks.rpc).toHaveBeenCalledWith("get_installment_plans", {
      p_today: "2026-12-31",
    });
    expect(mocks.rpc).toHaveBeenCalledWith("get_installments_due", {
      p_from_date: "2026-12-31",
      p_to_date: "2027-01-30",
      p_today: "2026-12-31",
    });
    expect(mocks.getUser).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed read RPC payloads instead of accepting untrusted shapes", async () => {
    mocks.rpc.mockImplementation(async (name: string) =>
      name === "get_installment_plans"
        ? { data: [{ plan_id: "not-a-uuid" }], error: null }
        : { data: [], error: null },
    );
    await expect(
      new SupabaseInstallmentsRepository().load("2026-12-31"),
    ).rejects.toThrow();
  });

  it("preserves text minor units and validates mutation RPC results", async () => {
    mocks.rpc.mockResolvedValue({
      data: [
        {
          payment_id: "d4061b9e-9c72-400f-87bc-54ba137ff82e",
          transaction_id: "6319f1d4-dcff-4346-b958-7d72e25e9463",
        },
      ],
      error: null,
    });
    const id = await new SupabaseInstallmentsRepository().pay({
      installmentId: "59d40b69-7164-4832-9366-a5188d826473",
      amountMinor: "9007199254740991",
      accountId: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
      paidOn: "2026-12-07",
      idempotencyKey: "retry-stable-key",
    });
    expect(id).toBe("d4061b9e-9c72-400f-87bc-54ba137ff82e");
    expect(mocks.rpc).toHaveBeenCalledWith("pay_installment", {
      p_installment_id: "59d40b69-7164-4832-9366-a5188d826473",
      p_amount_minor: "9007199254740991",
      p_account_id: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
      p_paid_on: "2026-12-07",
      p_idempotency_key: "retry-stable-key",
    });
  });
});
