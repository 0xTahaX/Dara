import { fromInteger, sum, unwrapOrThrow } from "@/lib/money";
import { ledgerErrorMessages } from "@/lib/ledger/error-messages";
import type { Money as CoreMoney } from "@/lib/money";
import type { Money as LegacyMoney } from "@/features/shared/types";
import {
  toDomainMoney,
  toLegacyMoney,
} from "@/features/shared/domain-money-adapter";
import * as domain from "./domain";
import type {
  Debt as LegacyDebt,
  DebtDirection,
  DebtPayment as LegacyDebtPayment,
} from "./types";

function toDomainDebt(debt: LegacyDebt): domain.Debt {
  const principal = BigInt(debt.totalAmount.amount);
  const chargeTotal = (debt.charges ?? [])
    .filter((charge) => charge.status === "active")
    .reduce((total, charge) => total + BigInt(charge.amount.amount), 0n);
  const activePayments = debt.payments.filter(
    (payment) => payment.status !== "void",
  );
  const paidTotal = activePayments.reduce(
    (total, payment) => total + BigInt(payment.amount.amount),
    0n,
  );
  const maximum = BigInt(Number.MAX_SAFE_INTEGER);
  if (
    principal + chargeTotal > maximum ||
    paidTotal > maximum ||
    principal + chargeTotal - paidTotal > maximum
  )
    throw new RangeError("مبلغ از محدودهٔ نمایش دقیق این نسخه بیشتر است.");
  return {
    id: debt.id,
    direction: debt.direction,
    counterparty: debt.counterparty,
    total: toDomainMoney({
      amount: Number(principal + chargeTotal),
      currency: debt.totalAmount.currency,
    }),
    dueDate: debt.dueDate?.slice(0, 10) ?? null,
    ...(debt.note ? { note: debt.note } : {}),
    payments: activePayments.map((payment) => ({
      id: payment.id,
      date: payment.date.slice(0, 10),
      amount: toDomainMoney(payment.amount),
    })),
  };
}

function singleCurrency(
  values: readonly CoreMoney[],
  currency: LegacyMoney["currency"],
): LegacyMoney {
  const other = values.find((item) => item.currency !== currency);
  if (other)
    throw new TypeError(
      "The current debt UI supports one currency; use the per-currency domain totals.",
    );
  const value = values.find((item) => item.currency === currency);
  return value ? toLegacyMoney(value) : { amount: 0, currency };
}

export function getDebtPaidAmount(debt: LegacyDebt): LegacyMoney {
  return toLegacyMoney(
    unwrapOrThrow(domain.getDebtPaidAmount(toDomainDebt(debt))),
  );
}

export function getDebtSummaryItem(debt: LegacyDebt, today: string) {
  const model = toDomainDebt(debt);
  const status = unwrapOrThrow(domain.getDebtStatus(model, today.slice(0, 10)));
  const paid = unwrapOrThrow(domain.getDebtPaidAmount(model));
  const remaining = unwrapOrThrow(domain.getDebtRemaining(model));
  return {
    debt,
    paid: toLegacyMoney(paid),
    remaining: toLegacyMoney(remaining),
    status,
  };
}

export type LegacyDebtOverview = {
  items: ReturnType<typeof getDebtSummaryItem>[];
  totalIOwe: LegacyMoney;
  totalOwedToMe: LegacyMoney;
  overdueCount: number;
  dueInNext30Days: number;
};

export function getDebtOverview(
  debts: readonly LegacyDebt[],
  today: string,
): LegacyDebtOverview {
  const result = unwrapOrThrow(
    domain.getDebtOverview(debts.map(toDomainDebt), today.slice(0, 10)),
  );
  return {
    items: debts.map((debt) => getDebtSummaryItem(debt, today)),
    totalIOwe: singleCurrency(result.totalIOwe, "IRT"),
    totalOwedToMe: singleCurrency(result.totalOwedToMe, "IRT"),
    overdueCount: result.overdueCount,
    dueInNext30Days: result.dueInNext30Days,
  };
}

function persianError(code: string): string {
  return ledgerErrorMessages[code] ?? "اطلاعات پرداخت معتبر نیست.";
}

export function validateDebtPayment(
  debt: LegacyDebt,
  payments: readonly LegacyDebtPayment[],
  amount: number,
): string | undefined {
  const model = {
    ...toDomainDebt(debt),
    payments: payments.map((payment) => ({
      id: payment.id,
      date: payment.date.slice(0, 10),
      amount: toDomainMoney(payment.amount),
    })),
  };
  const validation = domain.validatePayment(
    model,
    fromInteger(amount, debt.totalAmount.currency),
  );
  return validation.ok ? undefined : persianError(validation.error.code);
}

export function getDebtRemaining(debt: LegacyDebt): LegacyMoney {
  return toLegacyMoney(
    unwrapOrThrow(domain.getDebtRemaining(toDomainDebt(debt))),
  );
}

export function sumDebtRemaining(
  items: readonly ReturnType<typeof getDebtSummaryItem>[],
  direction: DebtDirection,
): number {
  const values = items
    .filter((item) => item.debt.direction === direction)
    .map((item) => toDomainMoney(item.remaining));
  return toLegacyMoney(unwrapOrThrow(sum(values, "IRT"))).amount;
}
