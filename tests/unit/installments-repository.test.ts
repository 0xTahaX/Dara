import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
vi.mock("server-only", () => ({}));
import {
  installmentPlanRowSchema,
  installmentsDueRowSchema,
  mapInstallmentError,
  mapInstallmentPlanRow,
} from "@/features/installments/supabase-repository";

const planRow = {
  plan_id: "21c37b80-4709-484c-a9dd-50e13c675221",
  title: "خرید آزمایشی",
  store: "فروشگاه",
  note: null,
  total_minor: "10000",
  prepayment_minor: "1000",
  currency_code: "IRT",
  installment_count: 2,
  interval_months: 1,
  first_due_date: "2027-01-01",
  paid_minor: "2000",
  remaining_minor: "8000",
  outstanding_minor: "8000",
  status: "in_progress",
  cancelled_at: null,
  cancel_reason: null,
  installments: [
    {
      installment_id: "59d40b69-7164-4832-9366-a5188d826473",
      sequence_no: 1,
      due_date: "2027-01-01",
      amount_minor: "4500",
      paid_minor: "1000",
      remaining_minor: "3500",
      partial: true,
      status: "partial",
    },
  ],
  payments: [
    {
      payment_id: "33ffeba9-14f7-42d5-b28c-02b3c63bc81b",
      installment_id: null,
      kind: "prepayment",
      paid_on: "2026-12-07",
      amount_minor: "1000",
      currency_code: "IRT",
      account_id: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
      transaction_id: "17573d80-f69f-4c4a-96bc-1aa55b6e0e29",
      status: "active",
      voided_at: null,
      void_reason: null,
    },
    {
      payment_id: "d4061b9e-9c72-400f-87bc-54ba137ff82e",
      installment_id: "59d40b69-7164-4832-9366-a5188d826473",
      kind: "installment",
      paid_on: "2026-12-07",
      amount_minor: "1000",
      currency_code: "IRT",
      account_id: "b3f9c3d4-5b6e-4781-9012-3456789abcde",
      transaction_id: "6319f1d4-dcff-4346-b958-7d72e25e9463",
      status: "void",
      voided_at: "2026-12-14T21:08:37.689496+00:00",
      void_reason: "probe",
    },
  ],
  created_at: "2026-12-14T21:08:37.689496+00:00",
  updated_at: "2026-12-14T21:08:37.689496+00:00",
};

describe("observed Phase 9-A installment RPC response schemas", () => {
  it("maps canonical plan, nested schedule and payment states without losing void history", () => {
    const parsed = z.array(installmentPlanRowSchema).parse([planRow])[0]!;
    const mapped = mapInstallmentPlanRow(parsed);
    expect(mapped.plan.status).toBe("active");
    expect(mapped.plan.prepaymentActive).toBe(true);
    expect(mapped.plan.prepaymentTransactionId).toBe(
      planRow.payments[0]!.transaction_id,
    );
    expect(mapped.installments[0]).toMatchObject({
      dueDate: "2027-01-01T12:00:00",
      amount: { amount: 4500, currency: "IRT" },
      paidAmount: { amount: 1000, currency: "IRT" },
      status: "partial",
    });
    expect(mapped.payments[1]).toMatchObject({
      status: "void",
      amount: { amount: 1000, currency: "IRT" },
      voidReason: "probe",
    });
  });

  it("does not count a voided prepayment in the legacy plan paid total", () => {
    const raw = {
      ...planRow,
      payments: [
        {
          ...planRow.payments[0]!,
          status: "void" as const,
          voided_at: "2026-12-14T21:08:37.689496+00:00",
          void_reason: "probe",
        },
        planRow.payments[1]!,
      ],
    };
    const parsed = z.array(installmentPlanRowSchema).parse([raw])[0]!;
    expect(mapInstallmentPlanRow(parsed).plan.prepaymentActive).toBe(false);
  });

  it("requires integer minor-unit strings, canonical statuses, and date-only values", () => {
    expect(
      installmentPlanRowSchema.safeParse({ ...planRow, total_minor: "10.5" })
        .success,
    ).toBe(false);
    expect(
      installmentPlanRowSchema.safeParse({ ...planRow, status: "active" })
        .success,
    ).toBe(false);
    expect(
      installmentPlanRowSchema.safeParse({
        ...planRow,
        first_due_date: "01/01/2027",
      }).success,
    ).toBe(false);
    expect(
      installmentsDueRowSchema.safeParse({
        plan_id: planRow.plan_id,
        title: planRow.title,
        store: planRow.store,
        installment_id: planRow.installments[0]!.installment_id,
        sequence_no: 1,
        due_date: "2027-01-01",
        amount_minor: "4500",
        paid_minor: "1000",
        remaining_minor: "3500",
        status: "partial",
        partial: true,
      }).success,
    ).toBe(true);
  });

  it("turns known RPC errors into concise Persian messages", () => {
    expect(
      mapInstallmentError({ message: "P0001: INSUFFICIENT_FUNDS" }),
    ).toContain("کافی نیست");
    expect(
      mapInstallmentError({ message: "P0001: SCHEDULE_LOCKED_AFTER_PAYMENT" }),
    ).toContain("قابل ویرایش نیست");
    expect(mapInstallmentError(new Error("network detail"))).toContain(
      "ممکن نشد",
    );
  });
});
