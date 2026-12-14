import { describe, expect, it } from "vitest";
import { accountsRepository } from "@/features/accounts/repository";
import { getAccountBalance } from "@/features/accounts/selectors";
import { MOCK_TRANSACTIONS } from "@/features/transactions/mock-data";
import {
  getInstallmentOverview,
  getInstallmentPaidAmount,
  getInstallmentRemaining,
  getInstallmentStatus,
  getOverdueInstallments,
  getPlanPaidTotal,
  getPlanRemaining,
  getPlanStatus,
  getUpcomingInstallments,
  validateInstallmentPayment,
} from "@/features/installments/selectors";
import {
  MOCK_INSTALLMENTS,
  MOCK_INSTALLMENT_PAYMENTS,
  MOCK_INSTALLMENT_PLANS,
} from "@/features/installments/mock-data";
import { installmentsRepository } from "@/features/installments/repository";

describe("installment selectors and rules", () => {
  it("counts a prepayment once and reconciles partial and completed plans", () => {
    const laptop = MOCK_INSTALLMENT_PLANS.find(
      (plan) => plan.id === "plan-laptop",
    )!;
    const washer = MOCK_INSTALLMENT_PLANS.find(
      (plan) => plan.id === "plan-washer",
    )!;
    expect(
      getPlanPaidTotal(laptop, MOCK_INSTALLMENTS, MOCK_INSTALLMENT_PAYMENTS)
        .amount,
    ).toBe(60_000_000);
    expect(
      getPlanRemaining(laptop, MOCK_INSTALLMENTS, MOCK_INSTALLMENT_PAYMENTS)
        .amount,
    ).toBe(0);
    expect(
      getInstallmentPaidAmount(
        MOCK_INSTALLMENTS.find((item) => item.id === "washer-i1")!,
        MOCK_INSTALLMENT_PAYMENTS,
      ).amount,
    ).toBe(1_000_000);
    expect(
      getInstallmentRemaining(
        MOCK_INSTALLMENTS.find((item) => item.id === "washer-i1")!,
        MOCK_INSTALLMENT_PAYMENTS,
      ).amount,
    ).toBe(2_000_000);
    expect(
      getPlanPaidTotal(washer, MOCK_INSTALLMENTS, MOCK_INSTALLMENT_PAYMENTS)
        .amount,
    ).toBe(4_000_000);
    expect(
      getPlanRemaining(washer, MOCK_INSTALLMENTS, MOCK_INSTALLMENT_PAYMENTS)
        .amount,
    ).toBe(14_000_000);
  });

  it("rejects duplicate IDs, zero amounts, and overpayments but accepts valid partial payment", () => {
    const item = MOCK_INSTALLMENTS.find(
      (installment) => installment.id === "washer-i1",
    )!;
    const duplicateId = MOCK_INSTALLMENT_PAYMENTS.find(
      (payment) => payment.id === "washer-payment-1",
    )!;
    expect(
      validateInstallmentPayment(item, MOCK_INSTALLMENT_PAYMENTS, {
        paymentId: duplicateId.id,
        amount: { amount: 1, currency: "IRT" },
      }),
    ).toContain("قبلاً");
    expect(
      validateInstallmentPayment(item, MOCK_INSTALLMENT_PAYMENTS, {
        paymentId: "zero",
        amount: { amount: 0, currency: "IRT" },
      }),
    ).toContain("بزرگ‌تر از صفر");
    expect(
      validateInstallmentPayment(item, MOCK_INSTALLMENT_PAYMENTS, {
        paymentId: "over",
        amount: { amount: 2_000_001, currency: "IRT" },
      }),
    ).toContain("بیشتر");
    expect(
      validateInstallmentPayment(item, MOCK_INSTALLMENT_PAYMENTS, {
        paymentId: "partial",
        amount: { amount: 2_000_000, currency: "IRT" },
      }),
    ).toBeUndefined();
  });

  it("lists due, overdue, and upcoming installments across the year boundary", () => {
    const upcoming = getUpcomingInstallments(
      MOCK_INSTALLMENT_PLANS,
      MOCK_INSTALLMENTS,
      MOCK_INSTALLMENT_PAYMENTS,
      "2026-12-07T12:00:00",
    );
    expect(upcoming.map(({ installment }) => installment.id)).toEqual([
      "washer-i4",
      "phone-i6",
    ]);
    expect(
      getOverdueInstallments(
        MOCK_INSTALLMENT_PLANS,
        MOCK_INSTALLMENTS,
        MOCK_INSTALLMENT_PAYMENTS,
        "2026-12-07T12:00:00",
      ).length,
    ).toBe(6);
    expect(
      getInstallmentStatus(
        MOCK_INSTALLMENTS.find((item) => item.id === "phone-i6")!,
        MOCK_INSTALLMENT_PAYMENTS,
        "2026-12-25T12:00:00",
      ),
    ).toBe("upcoming");
    expect(
      getPlanStatus(
        MOCK_INSTALLMENT_PLANS.find((plan) => plan.id === "plan-laptop")!,
        MOCK_INSTALLMENTS,
        MOCK_INSTALLMENT_PAYMENTS,
        "2026-12-07T12:00:00",
      ),
    ).toBe("completed");
  });

  it("keeps overdue installment counts distinct from plan-status legend counts", () => {
    const overdue = getOverdueInstallments(
      MOCK_INSTALLMENT_PLANS,
      MOCK_INSTALLMENTS,
      MOCK_INSTALLMENT_PAYMENTS,
      "2026-12-07T12:00:00",
    );
    const overview = getInstallmentOverview(
      MOCK_INSTALLMENT_PLANS,
      MOCK_INSTALLMENTS,
      MOCK_INSTALLMENT_PAYMENTS,
      "2026-12-07T12:00:00",
    );
    expect(overdue).toHaveLength(6);
    expect(overview.counts.pending).toBe(0);
    expect(overview.counts.overdue).toBe(2);
    expect(
      overdue.every(
        ({ plan }) =>
          getPlanStatus(
            plan,
            MOCK_INSTALLMENTS,
            MOCK_INSTALLMENT_PAYMENTS,
            "2026-12-07T12:00:00",
          ) === "overdue",
      ),
    ).toBe(true);
  });

  it("does not count an unpaid due item as an account expense", async () => {
    const accounts = await accountsRepository.list();
    const transactions = MOCK_TRANSACTIONS;
    const before = getAccountBalance(accounts[0], transactions);
    const unpaid = MOCK_INSTALLMENTS.find((item) => item.id === "phone-i3")!;
    expect(
      getInstallmentPaidAmount(unpaid, MOCK_INSTALLMENT_PAYMENTS).amount,
    ).toBe(0);
    expect(
      getInstallmentStatus(
        unpaid,
        MOCK_INSTALLMENT_PAYMENTS,
        "2026-12-07T12:00:00",
      ),
    ).toBe("overdue");
    expect(getAccountBalance(accounts[0], transactions)).toEqual(before);
  });

  it("preserves percentage precision and returns integer zero values for empty lists", () => {
    const plan = {
      id: "precision-plan",
      title: "نمونه",
      store: "نمونه",
      totalAmount: { amount: 3, currency: "IRT" as const },
      prepayment: { amount: 0, currency: "IRT" as const },
      prepaymentTransactionId: null,
      installmentCount: 1,
      startDate: "2026-12-01T12:00:00",
      status: "active" as const,
    };
    const installment = {
      id: "precision-item",
      planId: plan.id,
      dueDate: "2026-12-01T12:00:00",
      amount: { amount: 3, currency: "IRT" as const },
      paidAmount: { amount: 1, currency: "IRT" as const },
      status: "partial" as const,
    };
    const payment = {
      id: "precision-payment",
      planId: plan.id,
      installmentId: installment.id,
      transactionId: "precision-transaction",
      date: "2026-12-01T12:00:00",
      kind: "installment" as const,
      amount: { amount: 1, currency: "IRT" as const },
    };
    expect(
      getInstallmentOverview(
        [plan],
        [installment],
        [payment],
        "2026-12-01T12:00:00",
      ).paidPercent,
    ).toBeCloseTo(100 / 3);

    expect(getInstallmentOverview([], [], [], "2026-12-07T12:00:00")).toEqual({
      totalPlans: 0,
      activeInstallmentsAmount: { amount: 0, currency: "IRT" },
      upcomingAmount: { amount: 0, currency: "IRT" },
      paidAmount: { amount: 0, currency: "IRT" },
      totalAmount: { amount: 0, currency: "IRT" },
      paidPercent: 0,
      counts: {
        completed: 0,
        overdue: 0,
        in_progress: 0,
        pending: 0,
        cancelled: 0,
      },
      paidPercentageBp: 0n,
      statusDistribution: [
        { status: "completed", count: 0n, percentageBp: 0n },
        { status: "overdue", count: 0n, percentageBp: 0n },
        { status: "in_progress", count: 0n, percentageBp: 0n },
        { status: "pending", count: 0n, percentageBp: 0n },
        { status: "cancelled", count: 0n, percentageBp: 0n },
      ],
    });
  });

  it("keeps plan schedules, paid amounts, and ledger expense references consistent", () => {
    const transactionById = new Map(
      MOCK_TRANSACTIONS.map((item) => [item.id, item]),
    );
    for (const plan of MOCK_INSTALLMENT_PLANS) {
      const schedule = MOCK_INSTALLMENTS.filter(
        (item) => item.planId === plan.id,
      );
      const scheduleTotal = schedule.reduce(
        (sum, item) => sum + item.amount.amount,
        0,
      );
      expect(plan.prepayment.amount + scheduleTotal).toBe(
        plan.totalAmount.amount,
      );
      for (const item of schedule) {
        expect(
          getInstallmentPaidAmount(item, MOCK_INSTALLMENT_PAYMENTS).amount,
        ).toBe(item.paidAmount.amount);
      }
    }
    for (const payment of MOCK_INSTALLMENT_PAYMENTS) {
      const transaction = transactionById.get(payment.transactionId);
      expect(transaction?.type).toBe("expense");
      expect(transaction?.amount.amount).toBe(payment.amount.amount);
    }
  });

  it("excludes void payments from active paid totals while retaining history records", () => {
    const installment = {
      id: "void-check-item",
      planId: "void-check-plan",
      dueDate: "2027-01-01",
      amount: { amount: 500, currency: "IRT" as const },
      paidAmount: { amount: 0, currency: "IRT" as const },
      status: "pending" as const,
    };
    const voidPayment = {
      id: "void-check-payment",
      planId: installment.planId,
      installmentId: installment.id,
      transactionId: "void-check-transaction",
      date: "2026-12-01",
      kind: "installment" as const,
      amount: { amount: 500, currency: "IRT" as const },
      status: "void" as const,
    };
    expect(getInstallmentPaidAmount(installment, [voidPayment]).amount).toBe(0);
    expect(getInstallmentRemaining(installment, [voidPayment]).amount).toBe(
      500,
    );
    expect(getInstallmentStatus(installment, [voidPayment], "2026-12-07")).toBe(
      "upcoming",
    );
    const plan = {
      id: installment.planId,
      title: "خرید",
      store: "فروشگاه",
      totalAmount: { amount: 1000, currency: "IRT" as const },
      prepayment: { amount: 500, currency: "IRT" as const },
      prepaymentTransactionId: "void-prepayment",
      prepaymentActive: false,
      installmentCount: 1,
      startDate: "2027-01-01",
      status: "active" as const,
    };
    expect(getPlanPaidTotal(plan, [installment], []).amount).toBe(0);
  });

  it("serves cloned mock records from the repository interface", async () => {
    const plans = await installmentsRepository.listPlans();
    const items = await installmentsRepository.listInstallments();
    const payments = await installmentsRepository.listPayments();
    expect(plans).toHaveLength(3);
    expect(items).toHaveLength(16);
    expect(payments).toHaveLength(11);
  });
});
