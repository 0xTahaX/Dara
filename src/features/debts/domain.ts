import { addIsoDays, isIsoDate } from "@/lib/format/jalali-date";
import { err, ok, sum } from "@/lib/money";
import type { CurrencyCode, Money, Result } from "@/lib/money";

export type DebtDirection = "i_owe" | "owed_to_me";
export type DebtStatus = "active" | "overdue" | "paid";
export type DebtPayment = Readonly<{ id: string; date: string; amount: Money }>;
export type Debt = Readonly<{
  id: string;
  direction: DebtDirection;
  counterparty: string;
  total: Money;
  dueDate: string | null;
  note?: string;
  payments: readonly DebtPayment[];
}>;
export type DebtSummary = Readonly<{
  debt: Debt;
  paid: Money;
  remaining: Money;
  status: DebtStatus;
}>;
export type DebtTotals = ReadonlyArray<Money>;
export type DebtOverview = Readonly<{
  items: readonly DebtSummary[];
  totalIOwe: DebtTotals;
  totalOwedToMe: DebtTotals;
  overdueCount: number;
  dueInNext30Days: number;
}>;

function fail(code: string, field?: string) {
  return err({ code, ...(field ? { field } : {}) });
}

export function createDebt(input: Omit<Debt, "payments">): Result<Debt> {
  if (!input.id.trim()) return fail("INVALID_DEBT_ID", "id");
  if (!input.counterparty.trim())
    return fail("INVALID_COUNTERPARTY", "counterparty");
  if (input.note && input.note.length > 240)
    return fail("NOTE_TOO_LONG", "note");
  if (input.total.amount <= 0n) return fail("INVALID_AMOUNT", "total");
  if (input.dueDate !== null && !isIsoDate(input.dueDate))
    return fail("INVALID_DATE", "dueDate");
  return ok({ ...input, payments: [] });
}

export function getDebtPaidAmount(debt: Debt): Result<Money> {
  const ids = new Set<string>();
  for (const payment of debt.payments) {
    if (!payment.id.trim()) return fail("INVALID_PAYMENT_ID", "id");
    if (ids.has(payment.id)) return fail("DUPLICATE_PAYMENT", "id");
    ids.add(payment.id);
    if (payment.amount.currency !== debt.total.currency)
      return fail("CURRENCY_MISMATCH", "payment.amount");
    if (payment.amount.amount <= 0n)
      return fail("INVALID_AMOUNT", "payment.amount");
    if (!isIsoDate(payment.date)) return fail("INVALID_DATE", "payment.date");
  }
  return sum(
    debt.payments.map((payment) => payment.amount),
    debt.total.currency,
  );
}

export function getDebtRemaining(debt: Debt): Result<Money> {
  const paid = getDebtPaidAmount(debt);
  if (!paid.ok) return paid;
  if (paid.value.amount > debt.total.amount)
    return fail("OVERPAYMENT", "payments");
  return ok({
    amount: debt.total.amount - paid.value.amount,
    currency: debt.total.currency,
  });
}

export function getDebtStatus(debt: Debt, today: string): Result<DebtStatus> {
  if (!isIsoDate(today) || (debt.dueDate !== null && !isIsoDate(debt.dueDate)))
    return fail("INVALID_DATE", "date");
  const remaining = getDebtRemaining(debt);
  if (!remaining.ok) return remaining;
  if (remaining.value.amount === 0n) return ok("paid");
  return ok(
    debt.dueDate !== null && debt.dueDate < today ? "overdue" : "active",
  );
}

export type AddDebtPayment = Readonly<{
  id: string;
  date: string;
  amount: Money;
}>;

// Validates and appends a payment in the pure domain; RPCs own ledger side effects.
export function addPayment(debt: Debt, payment: AddDebtPayment): Result<Debt> {
  if (!payment.id.trim()) return fail("INVALID_PAYMENT_ID", "id");
  if (debt.payments.some((item) => item.id === payment.id))
    return fail("DUPLICATE_PAYMENT", "id");
  if (payment.amount.amount === 0n) return fail("ZERO_AMOUNT", "amount");
  if (payment.amount.amount < 0n) return fail("INVALID_AMOUNT", "amount");
  if (payment.amount.currency !== debt.total.currency)
    return fail("CURRENCY_MISMATCH", "amount");
  if (!isIsoDate(payment.date)) return fail("INVALID_DATE", "date");
  const remaining = getDebtRemaining(debt);
  if (!remaining.ok) return remaining;
  if (remaining.value.amount === 0n) return fail("DEBT_ALREADY_PAID", "debt");
  if (payment.amount.amount > remaining.value.amount)
    return fail("OVERPAYMENT", "amount");
  return ok({ ...debt, payments: [...debt.payments, payment] });
}

function totalByCurrency(
  items: readonly { amount: Money }[],
): Result<DebtTotals> {
  const groups = new Map<CurrencyCode, Money[]>();
  for (const item of items) {
    const bucket = groups.get(item.amount.currency) ?? [];
    bucket.push(item.amount);
    groups.set(item.amount.currency, bucket);
  }
  const totals: Money[] = [];
  for (const [currency, values] of groups) {
    const total = sum(values, currency);
    if (!total.ok) return total;
    totals.push(total.value);
  }
  return ok(totals);
}

export function getDebtOverview(
  debts: readonly Debt[],
  today: string,
): Result<DebtOverview> {
  if (!isIsoDate(today)) return fail("INVALID_DATE", "today");
  const dueEnd = addIsoDays(today, 30);
  const items: DebtSummary[] = [];
  for (const debt of debts) {
    const status = getDebtStatus(debt, today);
    const paid = getDebtPaidAmount(debt);
    const remaining = getDebtRemaining(debt);
    if (!status.ok) return status;
    if (!paid.ok) return paid;
    if (!remaining.ok) return remaining;
    items.push({
      debt,
      status: status.value,
      paid: paid.value,
      remaining: remaining.value,
    });
  }
  const owe = totalByCurrency(
    items
      .filter((item) => item.debt.direction === "i_owe")
      .map((item) => ({ amount: item.remaining })),
  );
  const owed = totalByCurrency(
    items
      .filter((item) => item.debt.direction === "owed_to_me")
      .map((item) => ({ amount: item.remaining })),
  );
  if (!owe.ok) return owe;
  if (!owed.ok) return owed;
  return ok({
    items,
    totalIOwe: owe.value,
    totalOwedToMe: owed.value,
    overdueCount: items.filter((item) => item.status === "overdue").length,
    dueInNext30Days: items.filter(
      (item) =>
        item.remaining.amount > 0n &&
        item.debt.dueDate !== null &&
        item.debt.dueDate >= today &&
        item.debt.dueDate <= dueEnd,
    ).length,
  });
}

export function validatePayment(debt: Debt, amount: Money): Result<void> {
  if (amount.amount <= 0n)
    return fail(
      amount.amount === 0n ? "ZERO_AMOUNT" : "INVALID_AMOUNT",
      "amount",
    );
  if (amount.currency !== debt.total.currency)
    return fail("CURRENCY_MISMATCH", "amount");
  const remaining = getDebtRemaining(debt);
  if (!remaining.ok) return remaining;
  if (remaining.value.amount === 0n) return fail("DEBT_ALREADY_PAID", "debt");
  if (amount.amount > remaining.value.amount)
    return fail("OVERPAYMENT", "amount");
  return ok(undefined);
}

export function emptyDebtTotals(currency: CurrencyCode): Money {
  return { amount: 0n, currency };
}
