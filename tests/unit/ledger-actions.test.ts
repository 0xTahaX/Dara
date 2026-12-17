import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: vi.fn() }));
vi.mock("@/features/shared/data-repositories", () => ({
  getRepositories: vi.fn(),
}));
import { createTransactionAction } from "@/app/actions/ledger";
import { getVerifiedAuthUser } from "@/lib/auth/server-user";
import { getRepositories } from "@/features/shared/data-repositories";
import { revalidatePath } from "next/cache";

describe("ledger Server Action validation", () => {
  it("requires a UUID idempotency key and rejects malformed payloads before auth/repository calls", async () => {
    const result = await createTransactionAction({
      type: "expense",
      date: "2026-02-03",
      amountMinor: "1",
      accountId: "not-a-uuid",
      categoryId: "not-a-uuid",
      description: "x",
      idempotencyKey: "retry-key",
    });
    expect(result).toEqual({
      ok: false,
      message: "اطلاعات تراکنش را بررسی کنید.",
    });
    expect(vi.mocked(getVerifiedAuthUser)).not.toHaveBeenCalled();
    expect(vi.mocked(getRepositories)).not.toHaveBeenCalled();
  });

  it("authenticates, calls the repository with the retry key and revalidates ledger routes", async () => {
    const create = vi
      .fn()
      .mockResolvedValue("a8000000-1111-4111-8111-111111111111");
    vi.mocked(getVerifiedAuthUser).mockResolvedValue({
      id: "owner-user",
    } as never);
    vi.mocked(getRepositories).mockResolvedValue({
      transactions: { create },
    } as never);
    const payload = {
      type: "expense",
      date: "2026-02-03",
      amountMinor: "1500",
      accountId: "a8000000-1111-4111-8111-111111111111",
      categoryId: "b8000000-1111-4111-8111-111111111111",
      description: "test",
      idempotencyKey: "c8000000-1111-4111-8111-111111111111",
    };
    const result = await createTransactionAction(payload);
    expect(result.ok).toBe(true);
    expect(create).toHaveBeenCalledWith(payload);
    expect(create.mock.calls[0]?.[0]).not.toHaveProperty("user_id");
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith("/transactions");
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith("/accounts");
    expect(vi.mocked(revalidatePath)).toHaveBeenCalledWith("/dashboard");
  });
});
