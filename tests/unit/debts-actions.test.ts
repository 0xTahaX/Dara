import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  repos: vi.fn(),
  user: vi.fn(),
  bypass: vi.fn(),
  revalidate: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  addCharge: vi.fn(),
  voidCharge: vi.fn(),
  pay: vi.fn(),
  voidPayment: vi.fn(),
  archive: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/shared/data-repositories", () => ({
  getRepositories: mocks.repos,
}));
vi.mock("@/lib/auth/server-user", () => ({ getVerifiedAuthUser: mocks.user }));
vi.mock("@/lib/auth/e2e-bypass", () => ({
  isE2eAuthBypassEnabled: mocks.bypass,
}));
import {
  addDebtChargeAction,
  addDebtPaymentAction,
  archiveDebtAction,
  createDebtAction,
  updateDebtAction,
  voidDebtChargeAction,
  voidDebtPaymentAction,
} from "@/app/actions/debts";

const debtId = "11111111-1111-4111-8111-111111111111";
const accountId = "22222222-2222-4222-8222-222222222222";
const paymentId = "33333333-3333-4333-8333-333333333333";
const chargeId = "44444444-4444-4444-8444-444444444444";
const details = {
  direction: "i_owe",
  counterparty: "طرف حساب",
  principalMinor: "5000000",
  dueDate: "2027-01-06",
  reminderDays: 7,
  note: null,
  rateBasisPoints: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.bypass.mockReturnValue(false);
  mocks.user.mockResolvedValue({ id: "verified-user" });
  for (const fn of [
    mocks.create,
    mocks.update,
    mocks.addCharge,
    mocks.voidCharge,
    mocks.pay,
    mocks.voidPayment,
    mocks.archive,
  ])
    fn.mockResolvedValue("rpc-id");
  mocks.pay.mockResolvedValue({
    paymentId,
    transactionId: "55555555-5555-4555-8555-555555555555",
  });
  mocks.voidPayment.mockResolvedValue({
    paymentId,
    transactionId: "55555555-5555-4555-8555-555555555555",
  });
  mocks.repos.mockResolvedValue({
    debts: {
      create: mocks.create,
      update: mocks.update,
      addCharge: mocks.addCharge,
      voidCharge: mocks.voidCharge,
      pay: mocks.pay,
      voidPayment: mocks.voidPayment,
      archive: mocks.archive,
    },
  });
});

describe("debt Server Actions", () => {
  it("requires a verified user and validates all caller input", async () => {
    mocks.user.mockResolvedValue(null);
    expect(await createDebtAction(details)).toMatchObject({
      ok: false,
      message: "برای انجام این کار وارد حساب شوید.",
    });
    expect(
      await createDebtAction({ ...details, principalMinor: "1.2" }),
    ).toMatchObject({ ok: false });
    expect(mocks.create).not.toHaveBeenCalled();
  });

  it("creates/updates through the repository without accepting owner IDs", async () => {
    expect(await createDebtAction(details)).toMatchObject({ ok: true });
    expect(mocks.create).toHaveBeenCalledWith(details);
    expect(await updateDebtAction({ debtId, ...details })).toMatchObject({
      ok: true,
    });
    expect(mocks.update).toHaveBeenCalledWith(debtId, details);
    expect(mocks.repos).toHaveBeenCalled();
    for (const route of [
      "/debts",
      "/accounts",
      "/transactions",
      "/reports",
      "/dashboard",
    ])
      expect(mocks.revalidate).toHaveBeenCalledWith(route);
  });

  it("validates manual charges and maps their RPC errors centrally", async () => {
    const input = {
      debtId,
      chargeType: "interest",
      amountMinor: "200000",
      chargedOn: "2026-12-07",
      note: null,
    };
    expect(await addDebtChargeAction(input)).toMatchObject({ ok: true });
    expect(mocks.addCharge).toHaveBeenCalledWith(input);
    mocks.voidCharge.mockRejectedValue(new Error("CHARGE_VOID_WOULD_OVERPAY"));
    expect(
      await voidDebtChargeAction({ chargeId, reason: "بازبینی" }),
    ).toMatchObject({ ok: false, message: expect.stringContaining("مانده") });
  });

  it("passes stable payment retries unchanged and refreshes all ledger views", async () => {
    const input = {
      debtId,
      amountMinor: "1000000",
      accountId,
      paidOn: "2026-12-07",
      idempotencyKey: "retry-abc",
    };
    expect(await addDebtPaymentAction(input)).toMatchObject({
      ok: true,
      result: { paymentId },
    });
    expect(mocks.pay).toHaveBeenCalledWith(input);
    expect(
      await voidDebtPaymentAction({ paymentId, reason: null }),
    ).toMatchObject({ ok: true });
    expect(mocks.voidPayment).toHaveBeenCalledWith(
      paymentId,
      expect.any(String),
    );
    expect(mocks.revalidate.mock.calls.map(([path]) => path)).toEqual(
      expect.arrayContaining([
        "/debts",
        "/accounts",
        "/transactions",
        "/reports",
        "/dashboard",
      ]),
    );
  });

  it("archives through a design-system reason flow action and shows Persian failures", async () => {
    expect(await archiveDebtAction({ debtId, reason: "تسویه" })).toMatchObject({
      ok: true,
    });
    expect(mocks.archive).toHaveBeenCalledWith(debtId, "تسویه");
    mocks.archive.mockRejectedValue(new Error("DEBT_ARCHIVED"));
    expect(await archiveDebtAction({ debtId, reason: null })).toMatchObject({
      ok: false,
      message: expect.stringContaining("بایگانی"),
    });
  });
});
