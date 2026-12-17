import { addIsoDays, isIsoDate } from "@/lib/format/jalali-date";
import {
  getJalaliMonthLength,
  isoToJalaliParts,
  jalaliToIsoDate,
} from "@/lib/format/jalali-date";
import { allocate, err, ok, sum } from "@/lib/money";
import { percentBreakdown } from "@/lib/money";
import type { Money, Result } from "@/lib/money";
import type { LedgerAccount, LedgerExpense } from "@/lib/ledger";

export type InstallmentStatus = "paid" | "partial" | "overdue" | "upcoming";
export type InstallmentPlanStatus =
  "completed" | "overdue" | "in_progress" | "pending" | "cancelled";

export type ScheduledInstallment = Readonly<{
  id: string;
  planId: string;
  dueDate: string;
  amount: Money;
}>;
export type RealPayment = Readonly<{
  id: string;
  installmentId: string;
  accountId: string;
  date: string;
  amount: Money;
  transactionId: string;
}>;
export type InstallmentPlan = Readonly<{
  id: string;
  title: string;
  store: string;
  note?: string;
  total: Money;
  prepayment: Money;
  prepaymentTransactionId: string | null;
  firstDueDate: string;
  intervalMonths: number;
  installments: readonly ScheduledInstallment[];
  payments: readonly RealPayment[];
  cancelledAt?: string;
}>;
export type ScheduleInput = Readonly<{
  total: Money;
  prepayment: Money;
  count: number;
  firstDueDate: string;
  intervalMonths: number;
}>;
export type InstallmentStatusInfo = Readonly<{
  status: InstallmentStatus;
  partial: boolean;
  paid: Money;
  remaining: Money;
}>;

function moneyError(
  code: string,
  field?: string,
  details: Record<string, unknown> = {},
) {
  return err({ code, ...(field ? { field } : {}), ...details });
}

function addMonthsJalali(date: string, months: number): string {
  const { year, month, day } = isoToJalaliParts(date);
  const monthIndex = year * 12 + month - 1 + months;
  const targetYear = Math.floor(monthIndex / 12);
  const targetMonth = (monthIndex % 12) + 1;
  return jalaliToIsoDate({
    year: targetYear,
    month: targetMonth,
    day: Math.min(day, getJalaliMonthLength(targetYear, targetMonth)),
  });
}

// Builds exact equal installments with Jalali month-end clamping.
export function buildSchedule(
  input: ScheduleInput,
): Result<readonly ScheduledInstallment[]> {
  if (input.total.amount <= 0n) return moneyError("INVALID_TOTAL", "total");
  if (input.prepayment.currency !== input.total.currency) {
    return moneyError("CURRENCY_MISMATCH", "prepayment");
  }
  if (
    input.prepayment.amount < 0n ||
    input.prepayment.amount >= input.total.amount
  ) {
    return moneyError("INVALID_PREPAYMENT", "prepayment");
  }
  if (!Number.isSafeInteger(input.count) || input.count < 1) {
    return moneyError("INVALID_INSTALLMENT_COUNT", "count");
  }
  if (!Number.isSafeInteger(input.intervalMonths) || input.intervalMonths < 1) {
    return moneyError("INVALID_INTERVAL", "intervalMonths");
  }
  if (!isIsoDate(input.firstDueDate))
    return moneyError("INVALID_DATE", "firstDueDate");
  const remaining = {
    amount: input.total.amount - input.prepayment.amount,
    currency: input.total.currency,
  };
  const allocated = allocate(
    remaining,
    Array.from({ length: input.count }, () => 1n),
  );
  if (!allocated.ok) return allocated;
  return ok(
    allocated.value.map((amount, index) => ({
      id: `installment-${index + 1}`,
      planId: "",
      dueDate: addMonthsJalali(
        input.firstDueDate,
        index * input.intervalMonths,
      ),
      amount,
    })),
  );
}

export type CreatePlanInput = ScheduleInput &
  Readonly<{
    id: string;
    title: string;
    store: string;
    note?: string;
    prepaymentAccount?: LedgerAccount;
  }>;
export type CreatePlanResult = Readonly<{
  plan: InstallmentPlan;
  transactions: readonly LedgerExpense[];
}>;

// Creates a schedule and records only the real prepayment as an expense.
export function createPlan(input: CreatePlanInput): Result<CreatePlanResult> {
  if (!input.id.trim()) return moneyError("INVALID_PLAN_ID", "id");
  if (!input.title.trim()) return moneyError("INVALID_TITLE", "title");
  if (!input.store.trim()) return moneyError("INVALID_STORE", "store");
  const built = buildSchedule(input);
  if (!built.ok) return built;
  if (input.prepayment.amount > 0n && !input.prepaymentAccount) {
    return moneyError("MISSING_ACCOUNT", "prepaymentAccount");
  }
  if (
    input.prepaymentAccount &&
    input.prepaymentAccount.currency !== input.total.currency
  ) {
    return moneyError("CURRENCY_MISMATCH", "prepaymentAccount");
  }
  const planId = input.id;
  const installments = built.value.map((item) => ({
    ...item,
    id: `${planId}-i${item.id.slice("installment-".length)}`,
    planId,
  }));
  const transactionId =
    input.prepayment.amount > 0n ? `${planId}-prepayment` : null;
  const plan: InstallmentPlan = {
    id: planId,
    title: input.title,
    store: input.store,
    ...(input.note ? { note: input.note } : {}),
    total: input.total,
    prepayment: input.prepayment,
    prepaymentTransactionId: transactionId,
    firstDueDate: input.firstDueDate,
    intervalMonths: input.intervalMonths,
    installments,
    payments: [],
  };
  const transactions: readonly LedgerExpense[] = transactionId
    ? [
        {
          id: transactionId,
          status: "active",
          date: input.firstDueDate,
          type: "expense",
          accountId: input.prepaymentAccount!.id,
          amount: input.prepayment,
          description: `پیش‌پرداخت ${input.title}`,
          categoryId: "installments",
        },
      ]
    : [];
  return ok({ plan, transactions });
}

function paidByInstallment(
  plan: InstallmentPlan,
  installmentId: string,
): Result<Money> {
  const ids = new Set<string>();
  for (const payment of plan.payments) {
    if (!payment.id.trim())
      return moneyError("INVALID_PAYMENT_ID", "payment.id");
    if (ids.has(payment.id))
      return moneyError("DUPLICATE_PAYMENT", "payment.id");
    ids.add(payment.id);
    if (payment.amount.currency !== plan.total.currency) {
      return moneyError("CURRENCY_MISMATCH", "payment.amount");
    }
    if (payment.amount.amount <= 0n)
      return moneyError("INVALID_AMOUNT", "payment.amount");
    if (!isIsoDate(payment.date))
      return moneyError("INVALID_DATE", "payment.date");
    if (!plan.installments.some((item) => item.id === payment.installmentId)) {
      return moneyError("INSTALLMENT_NOT_FOUND", "payment.installmentId");
    }
  }
  const related = plan.payments.filter(
    (payment) => payment.installmentId === installmentId,
  );
  return sum(
    related.map((payment) => payment.amount),
    plan.total.currency,
  );
}

export function getInstallmentStatus(
  plan: InstallmentPlan,
  installment: ScheduledInstallment,
  today: string,
): Result<InstallmentStatusInfo> {
  if (!isIsoDate(today) || !isIsoDate(installment.dueDate))
    return moneyError("INVALID_DATE", "date");
  const paidResult = paidByInstallment(plan, installment.id);
  if (!paidResult.ok) return paidResult;
  const paid = paidResult.value;
  if (paid.amount >= installment.amount.amount) {
    return ok({
      status: "paid",
      partial: false,
      paid,
      remaining: { amount: 0n, currency: installment.amount.currency },
    });
  }
  const remaining = {
    amount: installment.amount.amount - paid.amount,
    currency: installment.amount.currency,
  };
  const partial = paid.amount > 0n;
  if (installment.dueDate < today)
    return ok({ status: "overdue", partial, paid, remaining });
  if (!partial)
    return ok({ status: "upcoming", partial: false, paid, remaining });
  return ok({ status: "partial", partial: true, paid, remaining });
}

export function getPlanStatus(
  plan: InstallmentPlan,
  today: string,
): Result<InstallmentPlanStatus> {
  if (plan.cancelledAt) return ok("cancelled");
  if (!isIsoDate(today)) return moneyError("INVALID_DATE", "today");
  if (!plan.installments.length)
    return moneyError("EMPTY_SCHEDULE", "installments");
  const statuses = plan.installments.map((item) =>
    getInstallmentStatus(plan, item, today),
  );
  const failure = statuses.find((status) => !status.ok);
  if (failure && !failure.ok) return failure;
  const values = statuses.flatMap((status) =>
    status.ok ? [status.value] : [],
  );
  if (values.every((item) => item.status === "paid")) return ok("completed");
  if (values.some((item) => item.status === "overdue")) return ok("overdue");
  if (
    plan.prepayment.amount > 0n ||
    values.some((item) => item.paid.amount > 0n)
  )
    return ok("in_progress");
  return ok("pending");
}

export type ApplyPaymentInput = Readonly<{
  plan: InstallmentPlan;
  installmentId: string;
  amount: Money;
  paymentId: string;
  accountId: string;
  account: LedgerAccount;
  date: string;
}>;
export type ApplyPaymentResult = Readonly<{
  plan: InstallmentPlan;
  transaction: LedgerExpense;
}>;

// Applies one actual payment and creates exactly one corresponding expense.
export function applyPayment(
  input: ApplyPaymentInput,
): Result<ApplyPaymentResult> {
  if (input.plan.cancelledAt) return moneyError("PLAN_CANCELLED", "plan");
  if (input.plan.payments.some((payment) => payment.id === input.paymentId))
    return moneyError("DUPLICATE_PAYMENT", "paymentId");
  if (input.amount.amount === 0n) return moneyError("ZERO_AMOUNT", "amount");
  if (input.amount.amount < 0n) return moneyError("INVALID_AMOUNT", "amount");
  if (!isIsoDate(input.date)) return moneyError("INVALID_DATE", "date");
  if (
    input.amount.currency !== input.plan.total.currency ||
    input.account.currency !== input.plan.total.currency
  ) {
    return moneyError("CURRENCY_MISMATCH", "amount");
  }
  if (input.account.id !== input.accountId)
    return moneyError("ACCOUNT_MISMATCH", "accountId");
  const installment = input.plan.installments.find(
    (item) => item.id === input.installmentId,
  );
  if (!installment) return moneyError("INSTALLMENT_NOT_FOUND", "installmentId");
  const status = getInstallmentStatus(input.plan, installment, input.date);
  if (!status.ok) return status;
  if (status.value.status === "paid")
    return moneyError("PLAN_ALREADY_COMPLETED", "installmentId");
  if (input.amount.amount > status.value.remaining.amount)
    return moneyError("OVERPAYMENT", "amount");
  const transactionId = `installment-payment-${input.paymentId}`;
  const payment: RealPayment = {
    id: input.paymentId,
    installmentId: installment.id,
    accountId: input.accountId,
    date: input.date,
    amount: input.amount,
    transactionId,
  };
  const updatedPlan: InstallmentPlan = {
    ...input.plan,
    installments: [...input.plan.installments],
    payments: [...input.plan.payments, payment],
  };
  return ok({
    plan: updatedPlan,
    transaction: {
      id: transactionId,
      status: "active",
      date: input.date,
      type: "expense",
      accountId: input.accountId,
      amount: input.amount,
      categoryId: "installments",
      description: `پرداخت قسط ${input.plan.title}`,
    },
  });
}

export function cancelPlan(
  plan: InstallmentPlan,
  cancelledAt: string,
): Result<InstallmentPlan> {
  if (plan.cancelledAt) return moneyError("PLAN_CANCELLED", "plan");
  if (!isIsoDate(cancelledAt)) return moneyError("INVALID_DATE", "cancelledAt");
  const state = getPlanStatus(plan, cancelledAt);
  if (!state.ok) return state;
  if (state.value === "completed")
    return moneyError("PLAN_ALREADY_COMPLETED", "plan");
  return ok({ ...plan, cancelledAt });
}

export type PlanEdits = Readonly<{
  title?: string;
  store?: string;
  note?: string;
  schedule?: ScheduleInput;
}>;

export function editPlan(
  plan: InstallmentPlan,
  edits: PlanEdits,
): Result<InstallmentPlan> {
  if (
    edits.schedule &&
    (plan.prepayment.amount > 0n || plan.payments.length > 0)
  ) {
    return moneyError("SCHEDULE_LOCKED_AFTER_PAYMENT", "schedule");
  }
  if (!edits.schedule) {
    return ok({
      ...plan,
      ...(edits.title !== undefined ? { title: edits.title } : {}),
      ...(edits.store !== undefined ? { store: edits.store } : {}),
      ...(edits.note !== undefined ? { note: edits.note } : {}),
    });
  }
  const schedule = buildSchedule(edits.schedule);
  if (!schedule.ok) return schedule;
  return ok({
    ...plan,
    total: edits.schedule.total,
    prepayment: edits.schedule.prepayment,
    firstDueDate: edits.schedule.firstDueDate,
    intervalMonths: edits.schedule.intervalMonths,
    installments: schedule.value.map((item, index) => ({
      ...item,
      id: `${plan.id}-i${index + 1}`,
      planId: plan.id,
    })),
    payments: [],
  });
}

export function getPaidTotal(plan: InstallmentPlan): Result<Money> {
  const ids = new Set<string>();
  for (const payment of plan.payments) {
    if (!payment.id.trim())
      return moneyError("INVALID_PAYMENT_ID", "payment.id");
    if (ids.has(payment.id))
      return moneyError("DUPLICATE_PAYMENT", "payment.id");
    ids.add(payment.id);
    if (payment.amount.amount <= 0n)
      return moneyError("INVALID_AMOUNT", "payment.amount");
    if (!isIsoDate(payment.date))
      return moneyError("INVALID_DATE", "payment.date");
    if (!plan.installments.some((item) => item.id === payment.installmentId)) {
      return moneyError("INSTALLMENT_NOT_FOUND", "payment.installmentId");
    }
  }
  const allPayments = plan.payments.map((payment) => payment.amount);
  const paid = sum(allPayments, plan.total.currency);
  if (!paid.ok) return paid;
  return ok({
    amount: paid.value.amount + plan.prepayment.amount,
    currency: plan.total.currency,
  });
}

export function getRemainingTotal(plan: InstallmentPlan): Result<Money> {
  const paid = getPaidTotal(plan);
  if (!paid.ok) return paid;
  return ok({
    amount:
      paid.value.amount >= plan.total.amount
        ? 0n
        : plan.total.amount - paid.value.amount,
    currency: plan.total.currency,
  });
}

export function getOutstandingCommitment(
  plans: readonly InstallmentPlan[],
): Result<readonly Money[]> {
  const byCurrency = new Map<string, bigint>();
  for (const plan of plans) {
    if (plan.cancelledAt) continue;
    const remaining = getRemainingTotal(plan);
    if (!remaining.ok) return remaining;
    byCurrency.set(
      plan.total.currency,
      (byCurrency.get(plan.total.currency) ?? 0n) + remaining.value.amount,
    );
  }
  return ok(
    [...byCurrency.entries()].map(([currency, amount]) => ({
      amount,
      currency: currency as Money["currency"],
    })),
  );
}

export function getUpcomingInstallments(
  plans: readonly InstallmentPlan[],
  today: string,
  days: number,
): Result<
  readonly {
    plan: InstallmentPlan;
    installment: ScheduledInstallment;
    remaining: Money;
  }[]
> {
  if (!isIsoDate(today) || !Number.isSafeInteger(days) || days < 0)
    return moneyError("INVALID_RANGE", "days");
  const end = addIsoDays(today, days);
  const upcoming: Array<{
    plan: InstallmentPlan;
    installment: ScheduledInstallment;
    remaining: Money;
  }> = [];
  for (const plan of plans) {
    if (plan.cancelledAt) continue;
    for (const installment of plan.installments) {
      const info = getInstallmentStatus(plan, installment, today);
      if (!info.ok) return info;
      if (info.value.status === "upcoming" && installment.dueDate <= end) {
        upcoming.push({ plan, installment, remaining: info.value.remaining });
      }
    }
  }
  return ok(
    upcoming.sort((a, b) =>
      a.installment.dueDate.localeCompare(b.installment.dueDate),
    ),
  );
}

export function getOverdueInstallments(
  plans: readonly InstallmentPlan[],
  today: string,
): Result<
  readonly {
    plan: InstallmentPlan;
    installment: ScheduledInstallment;
    remaining: Money;
    partial: boolean;
  }[]
> {
  const overdue: Array<{
    plan: InstallmentPlan;
    installment: ScheduledInstallment;
    remaining: Money;
    partial: boolean;
  }> = [];
  for (const plan of plans) {
    if (plan.cancelledAt) continue;
    for (const installment of plan.installments) {
      const info = getInstallmentStatus(plan, installment, today);
      if (!info.ok) return info;
      if (info.value.status === "overdue")
        overdue.push({
          plan,
          installment,
          remaining: info.value.remaining,
          partial: info.value.partial,
        });
    }
  }
  return ok(overdue);
}

export function getPaymentHistory(
  plan: InstallmentPlan,
): readonly RealPayment[] {
  return [...plan.payments].sort(
    (a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id),
  );
}

export function getStatusDistribution(
  plans: readonly InstallmentPlan[],
  today: string,
): Result<
  readonly {
    status: InstallmentPlanStatus;
    count: bigint;
    percentageBp: bigint;
  }[]
> {
  const statuses: InstallmentPlanStatus[] = [
    "completed",
    "overdue",
    "in_progress",
    "pending",
    "cancelled",
  ];
  const counts = new Map(statuses.map((status) => [status, 0n]));
  for (const plan of plans) {
    const status = getPlanStatus(plan, today);
    if (!status.ok) return status;
    counts.set(status.value, (counts.get(status.value) ?? 0n) + 1n);
  }
  const inputs = statuses.map((status) => ({
    status,
    amount: { amount: counts.get(status) ?? 0n, currency: "IRT" as const },
  }));
  if (!plans.length)
    return ok(
      inputs.map((item) => ({
        status: item.status,
        count: item.amount.amount,
        percentageBp: 0n,
      })),
    );
  const shares = percentBreakdown(inputs);
  if (!shares.ok) return shares;
  return ok(
    shares.value.map((item) => ({
      status: item.status,
      count: item.amount.amount,
      percentageBp: item.percentageBp,
    })),
  );
}

export function summarizeInstallments(
  plans: readonly InstallmentPlan[],
  today: string,
) {
  const distribution = getStatusDistribution(plans, today);
  if (!distribution.ok) return distribution;
  return ok({
    totalPlans: plans.length,
    counts: Object.fromEntries(
      distribution.value.map((item) => [item.status, item.count]),
    ) as Record<InstallmentPlanStatus, bigint>,
    distribution: distribution.value,
  });
}
