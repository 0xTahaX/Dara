import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { isoToJalaliParts, jalaliToIsoDate } from "@/lib/format/jalali-date";
import type { Money } from "@/lib/money";
import {
  applyPayment,
  buildSchedule,
  cancelPlan,
  createPlan,
  editPlan,
  getInstallmentStatus,
  getPlanStatus,
} from "@/features/installments/domain";

const m = (amount: bigint): Money => ({ amount, currency: "IRT" });
const sourceAccount = {
  id: "cash-a",
  currency: "IRT" as const,
  openingBalance: m(1_000_000n),
};
const createInput = {
  id: "plan-domain",
  title: "خرید نمونه",
  store: "فروشگاه نمونه",
  total: m(1_003n),
  prepayment: m(103n),
  count: 3,
  firstDueDate: "2024-09-21",
  intervalMonths: 1,
  prepaymentAccount: sourceAccount,
};

function value<T>(
  result: { ok: true; value: T } | { ok: false; error: unknown },
): T {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
}

describe("installment domain", () => {
  it("allocates any valid schedule exactly and never creates negative parts", () => {
    fc.assert(
      fc.property(
        fc.bigInt({ min: 1n, max: 1_000_000_000n }),
        fc.integer({ min: 0, max: 999 }),
        fc.integer({ min: 1, max: 36 }),
        (total, prepaymentSeed, count) => {
          const prepayment = BigInt(prepaymentSeed) % total;
          const schedule = value(
            buildSchedule({
              total: m(total),
              prepayment: m(prepayment),
              count,
              firstDueDate: "2024-09-21",
              intervalMonths: 1,
            }),
          );
          expect(schedule).toHaveLength(count);
          expect(schedule.every((item) => item.amount.amount >= 0n)).toBe(true);
          expect(
            schedule.reduce(
              (sum, item) => sum + item.amount.amount,
              prepayment,
            ),
          ).toBe(total);
        },
      ),
      { numRuns: 150 },
    );
  });

  it("clamps Jalali month-end dates and respects leap Esfand", () => {
    const startOfThirtyOneDayMonth = jalaliToIsoDate({
      year: 1403,
      month: 6,
      day: 31,
    });
    const schedule = value(
      buildSchedule({
        total: m(500n),
        prepayment: m(0n),
        count: 4,
        firstDueDate: startOfThirtyOneDayMonth,
        intervalMonths: 1,
      }),
    );
    expect(schedule.map((item) => isoToJalaliParts(item.dueDate))).toEqual([
      { year: 1403, month: 6, day: 31 },
      { year: 1403, month: 7, day: 30 },
      { year: 1403, month: 8, day: 30 },
      { year: 1403, month: 9, day: 30 },
    ]);
    const leapEsfand = value(
      buildSchedule({
        total: m(300n),
        prepayment: m(0n),
        count: 2,
        firstDueDate: jalaliToIsoDate({ year: 1403, month: 12, day: 30 }),
        intervalMonths: 1,
      }),
    );
    expect(leapEsfand.map((item) => isoToJalaliParts(item.dueDate))).toEqual([
      { year: 1403, month: 12, day: 30 },
      { year: 1404, month: 1, day: 30 },
    ]);
    const nonLeapYear = value(
      buildSchedule({
        total: m(300n),
        prepayment: m(0n),
        count: 2,
        firstDueDate: jalaliToIsoDate({ year: 1404, month: 12, day: 29 }),
        intervalMonths: 1,
      }),
    );
    expect(isoToJalaliParts(nonLeapYear[0]!.dueDate)).toEqual({
      year: 1404,
      month: 12,
      day: 29,
    });
    expect(isoToJalaliParts(nonLeapYear[1]!.dueDate)).toEqual({
      year: 1405,
      month: 1,
      day: 29,
    });
  });

  it("creates no expense for the plan and exactly one for a positive prepayment", () => {
    const created = value(createPlan(createInput));
    expect(created.transactions).toHaveLength(1);
    expect(created.transactions[0]).toMatchObject({
      type: "expense",
      amount: m(103n),
      accountId: "cash-a",
    });
    const noPrepayment = value(
      createPlan({
        ...createInput,
        id: "no-prepay",
        prepayment: m(0n),
        prepaymentAccount: undefined,
      }),
    );
    expect(noPrepayment.transactions).toEqual([]);
    expect(
      noPrepayment.plan.installments.reduce(
        (sum, item) => sum + item.amount.amount,
        0n,
      ),
    ).toBe(1_003n);
  });

  it("supports partial/full real payments, idempotency, source currency, and one expense per payment", () => {
    const initial = value(
      createPlan({
        ...createInput,
        prepayment: m(0n),
        prepaymentAccount: undefined,
      }),
    );
    const firstInstallment = initial.plan.installments[0]!;
    const partial = value(
      applyPayment({
        plan: initial.plan,
        installmentId: firstInstallment.id,
        amount: m(100n),
        paymentId: "pay-1",
        accountId: "cash-a",
        account: sourceAccount,
        date: "2024-09-21",
      }),
    );
    expect(partial.transaction).toMatchObject({
      type: "expense",
      amount: m(100n),
      id: "installment-payment-pay-1",
    });
    const duplicate = applyPayment({
      plan: partial.plan,
      installmentId: firstInstallment.id,
      amount: m(1n),
      paymentId: "pay-1",
      accountId: "cash-a",
      account: sourceAccount,
      date: "2024-09-22",
    });
    expect(duplicate).toMatchObject({
      ok: false,
      error: { code: "DUPLICATE_PAYMENT" },
    });
    expect(
      applyPayment({
        plan: initial.plan,
        installmentId: firstInstallment.id,
        amount: m(0n),
        paymentId: "zero",
        accountId: "cash-a",
        account: sourceAccount,
        date: "2024-09-21",
      }),
    ).toMatchObject({ ok: false, error: { code: "ZERO_AMOUNT" } });
    expect(
      applyPayment({
        plan: initial.plan,
        installmentId: firstInstallment.id,
        amount: m(999n),
        paymentId: "over",
        accountId: "cash-a",
        account: sourceAccount,
        date: "2024-09-21",
      }),
    ).toMatchObject({ ok: false, error: { code: "OVERPAYMENT" } });
    const wrongAccount = {
      ...sourceAccount,
      currency: "USD" as const,
      openingBalance: { amount: 1n, currency: "USD" as const },
    };
    expect(
      applyPayment({
        plan: initial.plan,
        installmentId: firstInstallment.id,
        amount: m(1n),
        paymentId: "wrong-currency",
        accountId: "cash-a",
        account: wrongAccount,
        date: "2024-09-21",
      }),
    ).toMatchObject({ ok: false, error: { code: "CURRENCY_MISMATCH" } });
    const full = value(
      applyPayment({
        plan: partial.plan,
        installmentId: firstInstallment.id,
        amount: m(firstInstallment.amount.amount - 100n),
        paymentId: "pay-2",
        accountId: "cash-a",
        account: sourceAccount,
        date: "2024-09-22",
      }),
    );
    expect(
      getInstallmentStatus(full.plan, firstInstallment, "2024-09-22"),
    ).toMatchObject({ ok: true, value: { status: "paid", remaining: m(0n) } });
    expect(full.transaction.type).toBe("expense");
    expect(full.plan.payments).toHaveLength(2);
  });

  it("uses one canonical due boundary; overdue partial keeps its partial flag", () => {
    const plan = value(
      createPlan({
        ...createInput,
        prepayment: m(0n),
        prepaymentAccount: undefined,
      }),
    ).plan;
    const installment = plan.installments[0]!;
    expect(
      getInstallmentStatus(plan, installment, installment.dueDate),
    ).toMatchObject({
      ok: true,
      value: { status: "upcoming", partial: false },
    });
    expect(getInstallmentStatus(plan, installment, "2024-09-22")).toMatchObject(
      { ok: true, value: { status: "overdue", partial: false } },
    );
    const partial = value(
      applyPayment({
        plan,
        installmentId: installment.id,
        amount: m(1n),
        paymentId: "partial",
        accountId: "cash-a",
        account: sourceAccount,
        date: "2024-09-21",
      }),
    ).plan;
    expect(
      getInstallmentStatus(partial, installment, "2024-09-22"),
    ).toMatchObject({ ok: true, value: { status: "overdue", partial: true } });
    const legacyOverpaid = {
      ...plan,
      payments: [
        {
          id: "legacy-overpaid",
          installmentId: installment.id,
          accountId: "cash-a",
          date: installment.dueDate,
          amount: m(installment.amount.amount + 1n),
          transactionId: "legacy-overpaid-transaction",
        },
      ],
    };
    expect(
      getInstallmentStatus(legacyOverpaid, installment, installment.dueDate),
    ).toMatchObject({ ok: true, value: { status: "paid", remaining: m(0n) } });
    expect(getPlanStatus(partial, "2024-09-22")).toEqual({
      ok: true,
      value: "overdue",
    });
  });

  it("preserves payment history on cancel and locks schedule edits once paid", () => {
    const plan = value(
      createPlan({
        ...createInput,
        prepayment: m(0n),
        prepaymentAccount: undefined,
      }),
    ).plan;
    const item = plan.installments[0]!;
    const paid = value(
      applyPayment({
        plan,
        installmentId: item.id,
        amount: item.amount,
        paymentId: "history-1",
        accountId: "cash-a",
        account: sourceAccount,
        date: item.dueDate,
      }),
    );
    expect(
      editPlan(paid.plan, {
        title: "ویرایش عنوان",
        schedule: { ...createInput, prepayment: m(0n) },
      }),
    ).toMatchObject({
      ok: false,
      error: { code: "SCHEDULE_LOCKED_AFTER_PAYMENT" },
    });
    const renamed = value(
      editPlan(paid.plan, {
        title: "عنوان جدید",
        store: "فروشگاه جدید",
        note: "یادداشت",
      }),
    );
    expect(renamed.payments).toEqual(paid.plan.payments);
    const cancelled = value(cancelPlan(renamed, "2024-10-01"));
    expect(cancelled.payments).toEqual(paid.plan.payments);
    expect(getPlanStatus(cancelled, "2024-10-01")).toEqual({
      ok: true,
      value: "cancelled",
    });
    expect(
      applyPayment({
        plan: cancelled,
        installmentId: plan.installments[1]!.id,
        amount: m(1n),
        paymentId: "after-cancel",
        accountId: "cash-a",
        account: sourceAccount,
        date: "2024-10-01",
      }),
    ).toMatchObject({ ok: false, error: { code: "PLAN_CANCELLED" } });
  });
});
