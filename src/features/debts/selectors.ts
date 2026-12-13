import type { Money } from "@/features/shared/types";
import type {
  Debt,
  DebtDirection,
  DebtOverview,
  DebtPayment,
  DebtStatus,
} from "./types";

const zeroMoney = (): Money => ({ amount: 0, currency: "IRT" });

function checkedAmount(value: Money) {
  if (
    value.currency !== "IRT" ||
    !Number.isSafeInteger(value.amount) ||
    value.amount < 0
  ) {
    throw new RangeError(
      "Debt values must be non-negative integer IRT amounts.",
    );
  }
}

function addInteger(left: number, right: number) {
  const total = left + right;
  if (!Number.isSafeInteger(total))
    throw new RangeError("Debt total exceeds the safe integer range.");
  return total;
}

export function getDebtPaidAmount(debt: Debt): Money {
  checkedAmount(debt.totalAmount);
  let amount = 0;
  for (const payment of debt.payments) {
    checkedAmount(payment.amount);
    amount = addInteger(amount, payment.amount.amount);
  }
  if (amount > debt.totalAmount.amount) {
    throw new RangeError(
      "Recorded debt payments cannot exceed the debt amount.",
    );
  }
  return { amount, currency: debt.totalAmount.currency };
}

// Calculates paid/remaining and status against a caller-supplied calendar date.
export function getDebtSummaryItem(debt: Debt, today: string) {
  checkedAmount(debt.totalAmount);
  const paid = getDebtPaidAmount(debt);
  const remaining = Math.max(0, debt.totalAmount.amount - paid.amount);
  const status: DebtStatus =
    remaining === 0 ? "paid" : debt.dueDate < today ? "overdue" : "active";
  return {
    debt,
    paid,
    remaining: { amount: remaining, currency: debt.totalAmount.currency },
    status,
  };
}

function addDaysIso(date: string, days: number) {
  const [year, month, day] = date.split("-").map(Number);
  if (!year || !month || !day)
    throw new RangeError("Debt reference date must be YYYY-MM-DD.");
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return `${result.getUTCFullYear()}-${String(result.getUTCMonth() + 1).padStart(2, "0")}-${String(result.getUTCDate()).padStart(2, "0")}`;
}

// Summarizes each direction, overdue debts, and upcoming due dates.
export function getDebtOverview(
  debts: readonly Debt[],
  today: string,
): DebtOverview {
  const items = debts.map((debt) => getDebtSummaryItem(debt, today));
  const totals = new Map<DebtDirection, number>([
    ["i_owe", 0],
    ["owed_to_me", 0],
  ]);
  for (const item of items) {
    const direction = item.debt.direction;
    totals.set(
      direction,
      addInteger(totals.get(direction) ?? 0, item.remaining.amount),
    );
  }
  return {
    items,
    totalIOwe: { amount: totals.get("i_owe") ?? 0, currency: "IRT" },
    totalOwedToMe: { amount: totals.get("owed_to_me") ?? 0, currency: "IRT" },
    overdueCount: items.filter((item) => item.status === "overdue").length,
    dueInNext30Days: items.filter(
      (item) =>
        item.remaining.amount > 0 &&
        item.debt.dueDate >= today &&
        item.debt.dueDate <= addDaysIso(today, 30),
    ).length,
  };
}

// Returns a Persian field error for invalid or excessive UI-only payments.
export function validateDebtPayment(
  debt: Debt,
  payments: readonly DebtPayment[],
  amount: number,
): string | undefined {
  const paid = getDebtPaidAmount({ ...debt, payments: [...payments] });
  const remaining = Math.max(0, debt.totalAmount.amount - paid.amount);
  if (remaining === 0) return "این بدهی به‌طور کامل پرداخت شده است.";
  if (!Number.isSafeInteger(amount) || amount <= 0)
    return "مبلغ پرداخت باید بیشتر از صفر باشد.";
  if (amount > remaining)
    return "مبلغ پرداخت نمی‌تواند از ماندهٔ بدهی بیشتر باشد.";
  return undefined;
}

export function getDebtRemaining(debt: Debt) {
  const paid = getDebtPaidAmount(debt);
  return {
    amount: Math.max(0, debt.totalAmount.amount - paid.amount),
    currency: debt.totalAmount.currency,
  };
}

export function sumDebtRemaining(
  items: readonly ReturnType<typeof getDebtSummaryItem>[],
  direction: DebtDirection,
) {
  return items
    .filter((item) => item.debt.direction === direction)
    .reduce((total, item) => addInteger(total, item.remaining.amount), 0);
}

export { zeroMoney };
