import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRepositories: vi.fn(),
  getVerifiedAuthUser: vi.fn(),
  isE2eAuthBypassEnabled: vi.fn(),
  revalidatePath: vi.fn(),
  createPlan: vi.fn(),
  pay: vi.fn(),
  load: vi.fn(),
  updateSchedule: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/features/shared/data-repositories", () => ({
  getRepositories: mocks.getRepositories,
}));
vi.mock("@/lib/auth/server-user", () => ({
  getVerifiedAuthUser: mocks.getVerifiedAuthUser,
}));
vi.mock("@/lib/auth/e2e-bypass", () => ({
  isE2eAuthBypassEnabled: mocks.isE2eAuthBypassEnabled,
}));
import {
  createInstallmentPlanAction,
  payInstallmentAction,
  updateInstallmentScheduleAction,
} from "@/app/actions/installments";

describe("installment server actions", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isE2eAuthBypassEnabled.mockReturnValue(false);
    mocks.getVerifiedAuthUser.mockResolvedValue({ id: "verified-user" });
    mocks.createPlan.mockResolvedValue("21c37b80-4709-484c-a9dd-50e13c675221");
    mocks.pay.mockResolvedValue("d4061b9e-9c72-400f-87bc-54ba137ff82e");
    mocks.updateSchedule.mockResolvedValue(
      "21c37b80-4709-484c-a9dd-50e13c675221",
    );
    mocks.load.mockResolvedValue({
      plans: [
        {
          id: "21c37b80-4709-484c-a9dd-50e13c675221",
          prepayment: { amount: 10 },
        },
      ],
    });
    mocks.getRepositories.mockResolvedValue({
      installments: {
        createPlan: mocks.createPlan,
        pay: mocks.pay,
        load: mocks.load,
        updateSchedule: mocks.updateSchedule,
      },
    });
  });

  it("builds an exact schedule on the server and invalidates ledger views", async () => {
    const result = await createInstallmentPlanAction({
      title: "خرید",
      store: "فروشگاه",
      note: null,
      totalMinor: "10005",
      prepaymentMinor: "5",
      installmentCount: 2,
      intervalMonths: 1,
      firstDueDate: "2027-01-31",
      prepaymentAccountId: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
      prepaymentPaidOn: "2026-12-07",
      idempotencyKey: "phase9b-client-key",
    });
    expect(result).toEqual({
      ok: true,
      id: "21c37b80-4709-484c-a9dd-50e13c675221",
    });
    expect(mocks.createPlan).toHaveBeenCalledWith(
      expect.objectContaining({
        totalMinor: "10005",
        prepaymentMinor: "5",
        schedule: expect.arrayContaining([
          { sequenceNo: 1, dueDate: "2027-01-31", amountMinor: "5000" },
          expect.objectContaining({ sequenceNo: 2, amountMinor: "5000" }),
        ]),
      }),
    );
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/accounts");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/reports");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard");
  });

  it("rejects malformed values before calling the repository", async () => {
    const result = await createInstallmentPlanAction({
      title: "",
      totalMinor: "1.5",
    });
    expect(result.ok).toBe(false);
    expect(mocks.getRepositories).not.toHaveBeenCalled();
    expect(mocks.createPlan).not.toHaveBeenCalled();
  });

  it("rebuilds schedule edits from the stored prepayment and bigint amounts", async () => {
    const result = await updateInstallmentScheduleAction({
      planId: "21c37b80-4709-484c-a9dd-50e13c675221",
      totalMinor: "1000",
      installmentCount: 2,
      intervalMonths: 1,
      firstDueDate: "2027-01-01",
    });
    expect(result.ok).toBe(true);
    expect(mocks.load).toHaveBeenCalledTimes(1);
    expect(mocks.updateSchedule).toHaveBeenCalledWith(
      expect.objectContaining({
        totalMinor: "1000",
        schedule: [
          { sequenceNo: 1, dueDate: expect.any(String), amountMinor: "495" },
          { sequenceNo: 2, dueDate: expect.any(String), amountMinor: "495" },
        ],
      }),
    );
  });

  it("passes payment amounts as exact decimal strings", async () => {
    const result = await payInstallmentAction({
      installmentId: "59d40b69-7164-4832-9366-a5188d826473",
      accountId: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
      amountMinor: "9007199254740991",
      paidOn: "2026-12-07",
      idempotencyKey: "phase9b-payment-key",
    });
    expect(result.ok).toBe(true);
    expect(mocks.pay).toHaveBeenCalledWith(
      expect.objectContaining({
        amountMinor: "9007199254740991",
      }),
    );
  });
});
