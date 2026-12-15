import { basisPointsToNumberForDisplay, sum, unwrapOrThrow } from "@/lib/money";
import type { Money as LegacyMoney } from "@/features/shared/types";
import type { Money } from "@/lib/money";
import type { LedgerAccount } from "@/lib/ledger";
import {
  toDomainMoney,
  toLegacyMoney,
} from "@/features/shared/domain-money-adapter";
import * as domain from "./domain";
import type {
  Installment,
  InstallmentPayment,
  InstallmentPlan,
  QuickPayCandidate,
} from "./types";
import { getTodayIso } from "@/lib/format/today";

function dateOnly(value: Date | string): string {
  return value instanceof Date ? getTodayIso(value) : value.slice(0, 10);
}

function toDomainPlan(
  plan: InstallmentPlan,
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
): domain.InstallmentPlan {
  const schedule = installments
    .filter((item) => item.planId === plan.id)
    .map((item) => ({
      id: item.id,
      planId: item.planId,
      dueDate: item.dueDate.slice(0, 10),
      amount: toDomainMoney(item.amount),
    }));
  const unique = new Map<string, InstallmentPayment>();
  for (const payment of payments)
    if (
      payment.planId === plan.id &&
      payment.kind === "installment" &&
      payment.status !== "void" &&
      payment.installmentId &&
      !unique.has(payment.id)
    )
      unique.set(payment.id, payment);
  return {
    id: plan.id,
    title: plan.title,
    store: plan.store,
    total: toDomainMoney(plan.totalAmount),
    prepayment:
      plan.prepaymentActive === false
        ? { amount: 0n, currency: plan.prepayment.currency }
        : toDomainMoney(plan.prepayment),
    prepaymentTransactionId: plan.prepaymentTransactionId,
    firstDueDate: schedule[0]?.dueDate ?? plan.startDate.slice(0, 10),
    intervalMonths: 1,
    installments: schedule,
    payments: [...unique.values()].map((payment) => ({
      id: payment.id,
      installmentId: payment.installmentId!,
      accountId: "legacy-fixture",
      date: payment.date.slice(0, 10),
      amount: toDomainMoney(payment.amount),
      transactionId: payment.transactionId,
    })),
    ...(plan.status === "cancelled"
      ? { cancelledAt: plan.startDate.slice(0, 10) }
      : {}),
  };
}

function planForInstallment(
  installment: Installment,
  payments: readonly InstallmentPayment[],
): domain.InstallmentPlan {
  const item = {
    id: installment.id,
    planId: installment.planId,
    dueDate: installment.dueDate.slice(0, 10),
    amount: toDomainMoney(installment.amount),
  };
  const unique = new Map<string, InstallmentPayment>();
  for (const payment of payments)
    if (
      payment.installmentId === installment.id &&
      payment.kind === "installment" &&
      payment.status !== "void" &&
      !unique.has(payment.id)
    )
      unique.set(payment.id, payment);
  return {
    id: installment.planId,
    title: "",
    store: "",
    total: toDomainMoney(installment.amount),
    prepayment: { amount: 0n, currency: installment.amount.currency },
    prepaymentTransactionId: null,
    firstDueDate: item.dueDate,
    intervalMonths: 1,
    installments: [item],
    payments: [...unique.values()].map((payment) => ({
      id: payment.id,
      installmentId: installment.id,
      accountId: "legacy-fixture",
      date: payment.date.slice(0, 10),
      amount: toDomainMoney(payment.amount),
      transactionId: payment.transactionId,
    })),
  };
}

function domainStatus(
  plan: InstallmentPlan,
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
  today: Date | string,
) {
  return unwrapOrThrow(
    domain.getPlanStatus(
      toDomainPlan(plan, installments, payments),
      dateOnly(today),
    ),
  );
}

export function getInstallmentPaidAmount(
  installment: Installment,
  payments: readonly InstallmentPayment[],
): LegacyMoney {
  const plan = planForInstallment(installment, payments);
  const item = plan.installments[0]!;
  const status = unwrapOrThrow(
    domain.getInstallmentStatus(plan, item, item.dueDate),
  );
  return toLegacyMoney(status.paid);
}

export function getPlanPaidTotal(
  plan: InstallmentPlan,
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
): LegacyMoney {
  return toLegacyMoney(
    unwrapOrThrow(
      domain.getPaidTotal(toDomainPlan(plan, installments, payments)),
    ),
  );
}

export function getPlanRemaining(
  plan: InstallmentPlan,
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
): LegacyMoney {
  return toLegacyMoney(
    unwrapOrThrow(
      domain.getRemainingTotal(toDomainPlan(plan, installments, payments)),
    ),
  );
}

export function getInstallmentRemaining(
  installment: Installment,
  payments: readonly InstallmentPayment[],
): LegacyMoney {
  const plan = planForInstallment(installment, payments);
  return toLegacyMoney(
    unwrapOrThrow(
      domain.getInstallmentStatus(
        plan,
        plan.installments[0]!,
        plan.installments[0]!.dueDate,
      ),
    ).remaining,
  );
}

export function getInstallmentStatusInfo(
  installment: Installment,
  payments: readonly InstallmentPayment[],
  asOf: Date | string,
): domain.InstallmentStatusInfo {
  const plan = planForInstallment(installment, payments);
  return unwrapOrThrow(
    domain.getInstallmentStatus(plan, plan.installments[0]!, dateOnly(asOf)),
  );
}

export function getInstallmentStatus(
  installment: Installment,
  payments: readonly InstallmentPayment[],
  asOf: Date | string,
): domain.InstallmentStatus {
  return getInstallmentStatusInfo(installment, payments, asOf).status;
}

export type InstallmentDue = {
  plan: InstallmentPlan;
  installment: Installment;
  remaining: LegacyMoney;
  partial?: boolean;
};

export function getPlanStatus(
  plan: InstallmentPlan,
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
  asOf: Date | string,
): domain.InstallmentPlanStatus {
  return domainStatus(plan, installments, payments, asOf);
}

export function getUpcomingInstallments(
  plans: readonly InstallmentPlan[],
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
  asOf: Date | string,
  days = 30,
): InstallmentDue[] {
  const result = unwrapOrThrow(
    domain.getUpcomingInstallments(
      plans.map((plan) => toDomainPlan(plan, installments, payments)),
      dateOnly(asOf),
      days,
    ),
  );
  return result.map(({ plan, installment, remaining }) => ({
    plan: plans.find((item) => item.id === plan.id)!,
    installment: installments.find((item) => item.id === installment.id)!,
    remaining: toLegacyMoney(remaining),
  }));
}

export function getOverdueInstallments(
  plans: readonly InstallmentPlan[],
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
  asOf: Date | string,
): InstallmentDue[] {
  const result = unwrapOrThrow(
    domain.getOverdueInstallments(
      plans.map((plan) => toDomainPlan(plan, installments, payments)),
      dateOnly(asOf),
    ),
  );
  return result.map(({ plan, installment, remaining, partial }) => ({
    plan: plans.find((item) => item.id === plan.id)!,
    installment: installments.find((item) => item.id === installment.id)!,
    remaining: toLegacyMoney(remaining),
    partial,
  }));
}

export function validateInstallmentPayment(
  installment: Installment,
  payments: readonly InstallmentPayment[],
  candidate: QuickPayCandidate,
): string | undefined {
  if (!candidate.paymentId.trim()) return "شناسهٔ پرداخت معتبر نیست.";
  const item = installment;
  const plan = planForInstallment(item, payments);
  const account: LedgerAccount = {
    id: "legacy-preview",
    currency: item.amount.currency,
    openingBalance: { amount: 0n, currency: item.amount.currency },
  };
  const result = domain.applyPayment({
    plan,
    installmentId: item.id,
    amount: toDomainMoney(candidate.amount),
    paymentId: candidate.paymentId,
    accountId: account.id,
    account,
    date: item.dueDate.slice(0, 10),
  });
  if (result.ok) return undefined;
  switch (result.error.code) {
    case "DUPLICATE_PAYMENT":
      return "این پرداخت قبلاً ثبت شده است.";
    case "ZERO_AMOUNT":
    case "INVALID_AMOUNT":
      return "مبلغ پرداخت باید عدد صحیح و بزرگ‌تر از صفر باشد.";
    case "OVERPAYMENT":
      return "مبلغ پرداخت از ماندهٔ قسط بیشتر است.";
    case "CURRENCY_MISMATCH":
      return "واحد پول پرداخت با قسط سازگار نیست.";
    default:
      return "اطلاعات پرداخت معتبر نیست.";
  }
}

export type InstallmentOverview = {
  totalPlans: number;
  activeInstallmentsAmount: LegacyMoney;
  upcomingAmount: LegacyMoney;
  paidAmount: LegacyMoney;
  totalAmount: LegacyMoney;
  paidPercent: number;
  paidPercentageBp: bigint;
  counts: Record<domain.InstallmentPlanStatus, number>;
  statusDistribution: readonly {
    status: domain.InstallmentPlanStatus;
    count: bigint;
    percentageBp: bigint;
  }[];
};

function sumLegacy(
  values: readonly Money[],
  currency: LegacyMoney["currency"],
): bigint {
  return unwrapOrThrow(sum(values, currency)).amount;
}

// Aggregates all values by the same canonical status and returns exact plan-share BPs.
export function getInstallmentOverview(
  plans: readonly InstallmentPlan[],
  installments: readonly Installment[],
  payments: readonly InstallmentPayment[],
  asOf: Date | string,
): InstallmentOverview {
  const today = dateOnly(asOf);
  const domainPlans = plans.map((plan) =>
    toDomainPlan(plan, installments, payments),
  );
  const distribution = unwrapOrThrow(
    domain.getStatusDistribution(domainPlans, today),
  );
  const counts = Object.fromEntries(
    distribution.map((item) => [item.status, Number(item.count)]),
  ) as Record<domain.InstallmentPlanStatus, number>;
  const currency = plans[0]?.totalAmount.currency ?? "IRT";
  const totalValues = plans.map((plan) => toDomainMoney(plan.totalAmount));
  const totalAmount = sumLegacy(totalValues, currency);
  const paidValues = plans.map((plan) =>
    unwrapOrThrow(
      domain.getPaidTotal(toDomainPlan(plan, installments, payments)),
    ),
  );
  const paidAmount = sumLegacy(paidValues, currency);
  const activePlans = plans.filter((plan) => {
    const status = domainStatus(plan, installments, payments, today);
    return status !== "completed" && status !== "cancelled";
  });
  const outstanding = activePlans.flatMap((plan) => {
    const model = toDomainPlan(plan, installments, payments);
    return model.installments.map((item) => {
      const status = unwrapOrThrow(
        domain.getInstallmentStatus(model, item, today),
      );
      return status.remaining;
    });
  });
  const upcoming = unwrapOrThrow(
    domain.getUpcomingInstallments(domainPlans, today, 30),
  );
  const activeAmount = sumLegacy(outstanding, currency);
  const upcomingAmount = sumLegacy(
    upcoming.map((item) => item.remaining),
    currency,
  );
  const paidPercentageBp =
    totalAmount === 0n
      ? 0n
      : paidAmount > totalAmount
        ? 10_000n
        : (paidAmount * 10_000n) / totalAmount;
  return {
    totalPlans: plans.length,
    activeInstallmentsAmount: toLegacyMoney({ amount: activeAmount, currency }),
    upcomingAmount: toLegacyMoney({ amount: upcomingAmount, currency }),
    paidAmount: toLegacyMoney({ amount: paidAmount, currency }),
    totalAmount: toLegacyMoney({ amount: totalAmount, currency }),
    paidPercent: unwrapOrThrow(basisPointsToNumberForDisplay(paidPercentageBp)),
    paidPercentageBp,
    counts,
    statusDistribution: distribution,
  };
}
