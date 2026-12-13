import type { Account } from "@/features/accounts/types";
import type { Money as LegacyMoney } from "@/features/shared/types";
import type { Transaction } from "@/features/transactions/types";
import {
  getJalaliMonthLength,
  jalaliToIsoDate,
} from "@/lib/format/jalali-date";
import { fromInteger, toNumberForDisplay, unwrapOrThrow } from "@/lib/money";
import type { Money } from "@/lib/money";
import type { LedgerAccount, LedgerTransaction } from "@/lib/ledger";

// Bridges the current IRT number fixtures into the bigint ledger domain.
export function toLedgerAccount(account: Account): LedgerAccount {
  return {
    id: account.id,
    currency: account.openingBalance.currency,
    openingBalance: fromInteger(
      account.openingBalance.amount,
      account.openingBalance.currency,
    ),
  };
}

export function toLedgerTransaction(
  transaction: Transaction,
): LedgerTransaction {
  const base = {
    id: transaction.id,
    status: transaction.status,
    date: transaction.date.slice(0, 10),
    amount: fromInteger(transaction.amount.amount, transaction.amount.currency),
    description: transaction.description,
  };
  if (transaction.type === "transfer") {
    return {
      ...base,
      type: "transfer",
      fromAccountId: transaction.fromAccountId,
      toAccountId: transaction.toAccountId,
    };
  }
  return {
    ...base,
    type: transaction.type,
    accountId: transaction.accountId,
    categoryId: transaction.categoryId,
  };
}

export function toLegacyMoney(value: Money): LegacyMoney {
  if (value.currency !== "IRT") {
    throw new TypeError("The legacy finance UI supports IRT only.");
  }
  return {
    amount: unwrapOrThrow(toNumberForDisplay(value)),
    currency: value.currency,
  };
}

// Existing period controls use Jalali day keys; the core ledger accepts ISO Gregorian dates.
export function toLedgerRange(range: { startDate: string; endDate: string }) {
  const start = parseJalaliDate(range.startDate, false);
  const end = parseJalaliDate(range.endDate, true);
  return { from: start, to: end };
}

export function jalaliMonthRange(month: string) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) throw new RangeError(`Invalid Jalali month: ${month}`);
  const year = Number(match[1]);
  const monthNumber = Number(match[2]);
  const lastDay = getJalaliMonthLength(year, monthNumber);
  return {
    from: jalaliToIsoDate({ year, month: monthNumber, day: 1 }),
    to: jalaliToIsoDate({ year, month: monthNumber, day: lastDay }),
  };
}

function parseJalaliDate(value: string, clampEnd: boolean) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new RangeError(`Invalid Jalali date: ${value}`);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const monthLength = getJalaliMonthLength(year, month);
  const boundedDay = clampEnd ? Math.min(day, monthLength) : day;
  return jalaliToIsoDate({ year, month, day: boundedDay });
}

export function legacyMoneyAmount(value: Money) {
  return unwrapOrThrow(toNumberForDisplay(value));
}

export function legacyMoneyFromNumber(value: number): Money {
  return fromInteger(value, "IRT");
}
