import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  mapDebtError,
  mapDebtRow,
  debtRowSchema,
} from "@/features/debts/supabase-repository";

const debtId = "11111111-1111-4111-8111-111111111111";
const chargeId = "22222222-2222-4222-8222-222222222222";
const paymentId = "33333333-3333-4333-8333-333333333333";
const accountId = "44444444-4444-4444-8444-444444444444";
const transactionId = "55555555-5555-4555-8555-555555555555";
const stamp = "2026-12-01T10:00:00Z";
const row = {
  debt_id: debtId,
  direction: "i_owe",
  counterparty: "وام‌دهنده",
  principal_amount_minor: "5000000",
  currency_code: "IRT",
  due_date: "2027-01-06",
  reminder_days: 7,
  note: null,
  rate_basis_points: null,
  remaining_amount_minor: "5200000",
  status: "active",
  is_archived: false,
  archived_at: null,
  archive_reason: null,
  charges: [
    {
      charge_id: chargeId,
      charge_type: "interest",
      amount_minor: "200000",
      charged_on: "2026-12-07",
      note: null,
      status: "active",
      voided_at: null,
      void_reason: null,
    },
  ],
  payments: [
    {
      payment_id: paymentId,
      paid_on: "2026-12-07",
      amount_minor: "1000000",
      account_id: accountId,
      transaction_id: transactionId,
      status: "void",
      voided_at: stamp,
      void_reason: "تصحیح",
    },
  ],
  created_at: stamp,
  updated_at: stamp,
};

describe("debt RPC response contract", () => {
  it("keeps all RPC money columns as text until checked Money mapping", () => {
    const parsed = debtRowSchema.parse(row);
    expect(parsed.principal_amount_minor).toBe("5000000");
    expect(parsed.charges[0]?.amount_minor).toBe("200000");
    expect(parsed.payments[0]?.amount_minor).toBe("1000000");
    expect(mapDebtRow(parsed)).toMatchObject({
      id: debtId,
      totalAmount: { amount: 5_000_000, currency: "IRT" },
      charges: [
        {
          id: chargeId,
          status: "active",
          amount: { amount: 200_000, currency: "IRT" },
        },
      ],
      payments: [
        {
          id: paymentId,
          status: "void",
          amount: { amount: 1_000_000, currency: "IRT" },
        },
      ],
    });
  });

  it("rejects numeric money, malformed dates, unknown statuses and inconsistent aggregate history", () => {
    expect(() =>
      debtRowSchema.parse({ ...row, principal_amount_minor: 5_000_000 }),
    ).toThrow();
    expect(() =>
      debtRowSchema.parse({
        ...row,
        principal_amount_minor: "1" + "0".repeat(38),
      }),
    ).toThrow();
    expect(() =>
      debtRowSchema.parse({ ...row, due_date: "2026-02-30" }),
    ).toThrow();
    expect(() => debtRowSchema.parse({ ...row, status: "settled" })).toThrow();
    expect(() =>
      mapDebtRow(debtRowSchema.parse({ ...row, remaining_amount_minor: "1" })),
    ).toThrow(/reconcile/);
  });

  it("fails closed rather than rounding amounts outside the number-based view model", () => {
    const large = debtRowSchema.parse({
      ...row,
      principal_amount_minor: "9007199254740992",
      remaining_amount_minor: "9007199254740992",
      charges: [],
      payments: [],
    });
    expect(() => mapDebtRow(large)).toThrow("نمایش دقیق");
  });

  it("maps known database error codes to Persian and hides unknown SQL details", () => {
    expect(mapDebtError(new Error("OVERPAYMENT"))).toContain("ماندهٔ");
    expect(mapDebtError(new Error("secret postgres stack trace"))).toBe(
      "عملیات بدهی انجام نشد؛ اطلاعات را بررسی و دوباره تلاش کنید.",
    );
  });
});
