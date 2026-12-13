import { getJalaliMonthKey } from "@/lib/format/dates";
import { isIsoDate } from "@/lib/format/jalali-date";
import { isPositive, percentBreakdown, ratioBp } from "@/lib/money";
import type { CurrencyCode } from "@/lib/money/currencies";
import { err, ok, type Result } from "@/lib/money/result";
import type { Money } from "@/lib/money/types";
import type {
  CurrencyTotals,
  ExpenseCategoryTotal,
  LedgerAccount,
  LedgerRange,
  LedgerTransaction,
  MonthlyPoint,
  PeriodTotals,
  TransferOptions,
} from "./types";

function validDateTime(value: string) {
  const match =
    /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-](\d{2}):(\d{2}))$/.exec(
      value,
    );
  if (
    !match ||
    !isIsoDate(match[1] ?? "") ||
    !Number.isFinite(Date.parse(value))
  )
    return false;
  return (
    (match[2] ?? "00") < "24" &&
    (match[3] ?? "00") < "60" &&
    (match[4] ?? "00") < "60" &&
    (match[6] ?? "00") < "24" &&
    (match[7] ?? "00") < "60"
  );
}

function accountById(accounts: readonly LedgerAccount[], id: string) {
  return accounts.find((account) => account.id === id);
}

function checkTransactionShape(
  transaction: LedgerTransaction,
): Result<LedgerTransaction> {
  if (!transaction.id.trim())
    return err({ code: "REQUIRED_FIELD", field: "id" });
  if (!isIsoDate(transaction.date))
    return err({ code: "INVALID_DATE", field: "date" });
  if (!isPositive(transaction.amount))
    return err({ code: "INVALID_AMOUNT", field: "amount" });
  if (
    transaction.status === "void" &&
    transaction.voidedAt &&
    !validDateTime(transaction.voidedAt)
  ) {
    return err({ code: "INVALID_DATETIME", field: "voidedAt" });
  }
  return ok(transaction);
}

// Validates a transaction against account existence and currency constraints.
export function validateTransaction(
  transaction: LedgerTransaction,
  accounts: readonly LedgerAccount[],
): Result<LedgerTransaction> {
  const shape = checkTransactionShape(transaction);
  if (!shape.ok) return shape;
  if (transaction.type === "transfer") {
    if (transaction.fromAccountId === transaction.toAccountId) {
      return err({ code: "TRANSFER_SAME_ACCOUNT", field: "toAccountId" });
    }
    const source = accountById(accounts, transaction.fromAccountId);
    if (!source)
      return err({
        code: "ACCOUNT_NOT_FOUND",
        field: "fromAccountId",
        accountId: transaction.fromAccountId,
      });
    const destination = accountById(accounts, transaction.toAccountId);
    if (!destination)
      return err({
        code: "ACCOUNT_NOT_FOUND",
        field: "toAccountId",
        accountId: transaction.toAccountId,
      });
    if (
      source.currency !== destination.currency ||
      transaction.amount.currency !== source.currency
    ) {
      return err({
        code: "CROSS_CURRENCY_TRANSFER_UNSUPPORTED",
        field: "amount",
      });
    }
    return ok(transaction);
  }
  const account = accountById(accounts, transaction.accountId);
  if (!account)
    return err({
      code: "ACCOUNT_NOT_FOUND",
      field: "accountId",
      accountId: transaction.accountId,
    });
  if (transaction.amount.currency !== account.currency) {
    return err({
      code: "CURRENCY_MISMATCH",
      field: "amount",
      expected: account.currency,
      actual: transaction.amount.currency,
    });
  }
  return ok(transaction);
}

// Applies active ledger movements to one account without mutating source records.
export function accountBalance(
  account: LedgerAccount,
  transactions: readonly LedgerTransaction[],
): Result<Money> {
  if (account.openingBalance.currency !== account.currency) {
    return err({ code: "CURRENCY_MISMATCH", field: "openingBalance" });
  }
  let amount = account.openingBalance.amount;
  for (const transaction of transactions) {
    const belongs =
      transaction.type === "transfer"
        ? transaction.fromAccountId === account.id ||
          transaction.toAccountId === account.id
        : transaction.accountId === account.id;
    if (!belongs || transaction.status !== "active") continue;
    if (transaction.amount.currency !== account.currency) {
      return err({
        code: "CURRENCY_MISMATCH",
        field: "amount",
        transactionId: transaction.id,
      });
    }
    if (transaction.amount.amount < 0n)
      return err({
        code: "INVALID_AMOUNT",
        field: "amount",
        transactionId: transaction.id,
      });
    if (transaction.type === "income") amount += transaction.amount.amount;
    else if (
      transaction.type === "expense" ||
      transaction.fromAccountId === account.id
    )
      amount -= transaction.amount.amount;
    else amount += transaction.amount.amount;
  }
  return ok({ amount, currency: account.currency });
}

// Returns account totals grouped by currency; no implicit FX conversion occurs.
export function totalBalancesByCurrency(
  accounts: readonly LedgerAccount[],
  transactions: readonly LedgerTransaction[],
): Result<CurrencyTotals> {
  const totals = new Map<CurrencyCode, bigint>();
  for (const account of accounts) {
    const balance = accountBalance(account, transactions);
    if (!balance.ok) return balance;
    totals.set(
      account.currency,
      (totals.get(account.currency) ?? 0n) + balance.value.amount,
    );
  }
  return ok(
    [...totals]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([currency, amount]) => ({ amount, currency })),
  );
}

// Applies transfer validation and, by default, rejects source overdrafts.
export function validateTransfer(
  transaction: Extract<LedgerTransaction, { type: "transfer" }>,
  accounts: readonly LedgerAccount[],
  transactions: readonly LedgerTransaction[],
  options: TransferOptions = {},
): Result<typeof transaction> {
  const valid = validateTransaction(transaction, accounts);
  if (!valid.ok) return valid;
  if (options.allowNegativeBalance) return ok(transaction);
  const source = accountById(accounts, transaction.fromAccountId);
  if (!source)
    return err({ code: "ACCOUNT_NOT_FOUND", field: "fromAccountId" });
  const balance = accountBalance(source, transactions);
  if (!balance.ok) return balance;
  if (transaction.amount.amount > balance.value.amount) {
    return err({
      code: "INSUFFICIENT_FUNDS",
      field: "amount",
      available: balance.value.amount.toString(),
    });
  }
  return ok(transaction);
}

// Marks a transaction void while preserving the original ledger event.
export function voidTransaction<T extends LedgerTransaction>(
  transaction: T,
  voidedAt: string,
): Result<T> {
  if (transaction.status === "void")
    return err({ code: "ALREADY_VOID", transactionId: transaction.id });
  if (!validDateTime(voidedAt))
    return err({ code: "INVALID_DATETIME", field: "voidedAt" });
  return ok({ ...transaction, status: "void", voidedAt } as T);
}

// Models an edit as an immutable void of the old row plus a new active row.
export function amendTransaction(
  original: LedgerTransaction,
  replacement: LedgerTransaction,
  voidedAt: string,
  accounts: readonly LedgerAccount[],
): Result<{ previous: LedgerTransaction; replacement: LedgerTransaction }> {
  if (original.id === replacement.id)
    return err({ code: "AMENDMENT_ID_MUST_DIFFER", field: "replacement.id" });
  const voided = voidTransaction(original, voidedAt);
  if (!voided.ok) return voided;
  const validReplacement = validateTransaction(replacement, accounts);
  if (!validReplacement.ok) return validReplacement;
  if (replacement.status !== "active")
    return err({
      code: "REPLACEMENT_MUST_BE_ACTIVE",
      field: "replacement.status",
    });
  return ok({ previous: voided.value, replacement });
}

function duplicateId(transactions: readonly LedgerTransaction[]) {
  const seen = new Set<string>();
  for (const transaction of transactions) {
    if (seen.has(transaction.id)) return transaction.id;
    seen.add(transaction.id);
  }
  return undefined;
}

function validRange(range: LedgerRange): boolean {
  return isIsoDate(range.from) && isIsoDate(range.to) && range.from <= range.to;
}

function validateTransactionDates(
  transactions: readonly LedgerTransaction[],
): Result<void> {
  for (const transaction of transactions) {
    if (!isIsoDate(transaction.date)) {
      return err({
        code: "INVALID_DATE",
        field: "date",
        transactionId: transaction.id,
      });
    }
  }
  return ok(undefined);
}

function addCurrencyAmount(target: Map<CurrencyCode, bigint>, value: Money) {
  target.set(value.currency, (target.get(value.currency) ?? 0n) + value.amount);
}

function asMoneyList(values: Map<CurrencyCode, bigint>): Money[] {
  return [...values]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, amount]) => ({ amount, currency }));
}

// Totals each currency separately and excludes transfers and void rows.
export function periodTotals(
  transactions: readonly LedgerTransaction[],
  range: LedgerRange,
): Result<PeriodTotals> {
  if (!validRange(range))
    return err({ code: "INVALID_DATE_RANGE", field: "range" });
  const duplicate = duplicateId(transactions);
  if (duplicate)
    return err({ code: "DUPLICATE_TRANSACTION_ID", transactionId: duplicate });
  const dates = validateTransactionDates(transactions);
  if (!dates.ok) return dates;
  const income = new Map<CurrencyCode, bigint>();
  const expense = new Map<CurrencyCode, bigint>();
  for (const transaction of transactions) {
    if (
      transaction.status !== "active" ||
      transaction.type === "transfer" ||
      transaction.date < range.from ||
      transaction.date > range.to
    )
      continue;
    if (transaction.amount.amount < 0n)
      return err({
        code: "INVALID_AMOUNT",
        field: "amount",
        transactionId: transaction.id,
      });
    addCurrencyAmount(
      transaction.type === "income" ? income : expense,
      transaction.amount,
    );
  }
  const net = new Map<CurrencyCode, bigint>();
  for (const currency of new Set([...income.keys(), ...expense.keys()])) {
    net.set(
      currency,
      (income.get(currency) ?? 0n) - (expense.get(currency) ?? 0n),
    );
  }
  return ok({
    income: asMoneyList(income),
    expense: asMoneyList(expense),
    net: asMoneyList(net),
  });
}

// Calculates expense percentages independently per currency, always totaling 10,000 bp.
export function expenseBreakdown(
  transactions: readonly LedgerTransaction[],
  range: LedgerRange,
): Result<ExpenseCategoryTotal[]> {
  if (!validRange(range))
    return err({ code: "INVALID_DATE_RANGE", field: "range" });
  const duplicate = duplicateId(transactions);
  if (duplicate)
    return err({ code: "DUPLICATE_TRANSACTION_ID", transactionId: duplicate });
  const dates = validateTransactionDates(transactions);
  if (!dates.ok) return dates;
  const amounts = new Map<string, Money>();
  for (const transaction of transactions) {
    if (
      transaction.status !== "active" ||
      transaction.type !== "expense" ||
      transaction.date < range.from ||
      transaction.date > range.to
    )
      continue;
    if (transaction.amount.amount < 0n)
      return err({
        code: "INVALID_AMOUNT",
        field: "amount",
        transactionId: transaction.id,
      });
    const categoryId = transaction.categoryId ?? "uncategorized";
    const key = `${transaction.amount.currency}\u0000${categoryId}`;
    const previous = amounts.get(key);
    amounts.set(key, {
      amount: (previous?.amount ?? 0n) + transaction.amount.amount,
      currency: transaction.amount.currency,
    });
  }
  if ([...amounts.values()].every((amount) => amount.amount === 0n))
    return ok([]);
  const byCurrency = new Map<
    CurrencyCode,
    Array<{ categoryId: string; amount: Money }>
  >();
  for (const [key, amount] of amounts) {
    const [currency, categoryId] = key.split("\u0000") as [
      CurrencyCode,
      string,
    ];
    const items = byCurrency.get(currency) ?? [];
    items.push({ categoryId, amount });
    byCurrency.set(currency, items);
  }
  const output: ExpenseCategoryTotal[] = [];
  for (const currencyItems of byCurrency.values()) {
    const shares = percentBreakdown(currencyItems);
    if (!shares.ok) return shares;
    output.push(
      ...shares.value.map(({ categoryId, amount, percentageBp }) => ({
        categoryId,
        amount,
        percentageBp,
      })),
    );
  }
  return ok(
    output.sort(
      (left, right) =>
        left.amount.currency.localeCompare(right.amount.currency) ||
        (left.amount.amount === right.amount.amount
          ? left.categoryId.localeCompare(right.categoryId)
          : left.amount.amount > right.amount.amount
            ? -1
            : 1),
    ),
  );
}

function monthsBetween(fromMonth: string, toMonth: string): string[] {
  const [fromYear, fromMonthNumber] = fromMonth.split("-").map(Number);
  const [toYear, toMonthNumber] = toMonth.split("-").map(Number);
  const start = fromYear * 12 + fromMonthNumber - 1;
  const end = toYear * 12 + toMonthNumber - 1;
  return Array.from({ length: end - start + 1 }, (_, index) => {
    const absolute = start + index;
    return `${Math.floor(absolute / 12)}-${String((absolute % 12) + 1).padStart(2, "0")}`;
  });
}

// Groups inclusive Gregorian ranges by the existing Jalali month helper.
export function monthlySeries(
  transactions: readonly LedgerTransaction[],
  range: LedgerRange,
): Result<MonthlyPoint[]> {
  if (!validRange(range))
    return err({ code: "INVALID_DATE_RANGE", field: "range" });
  const duplicate = duplicateId(transactions);
  if (duplicate)
    return err({ code: "DUPLICATE_TRANSACTION_ID", transactionId: duplicate });
  const dates = validateTransactionDates(transactions);
  if (!dates.ok) return dates;
  const monthKeys = monthsBetween(
    getJalaliMonthKey(range.from),
    getJalaliMonthKey(range.to),
  );
  const totals = new Map(
    monthKeys.map((month) => [
      month,
      {
        income: new Map<CurrencyCode, bigint>(),
        expense: new Map<CurrencyCode, bigint>(),
      },
    ]),
  );
  for (const transaction of transactions) {
    if (
      transaction.status !== "active" ||
      transaction.type === "transfer" ||
      transaction.date < range.from ||
      transaction.date > range.to
    )
      continue;
    if (transaction.amount.amount < 0n)
      return err({
        code: "INVALID_AMOUNT",
        field: "amount",
        transactionId: transaction.id,
      });
    const month = totals.get(getJalaliMonthKey(transaction.date));
    if (!month) continue;
    addCurrencyAmount(
      transaction.type === "income" ? month.income : month.expense,
      transaction.amount,
    );
  }
  return ok(
    monthKeys.map((month) => {
      const total = totals.get(month);
      const income = asMoneyList(total?.income ?? new Map());
      const expense = asMoneyList(total?.expense ?? new Map());
      const currencies = new Set([
        ...income.map(({ currency }) => currency),
        ...expense.map(({ currency }) => currency),
      ]);
      const incomeAmounts = new Map(
        income.map((value) => [value.currency, value.amount]),
      );
      const expenseAmounts = new Map(
        expense.map((value) => [value.currency, value.amount]),
      );
      const net = [...currencies].sort().map((currency) => ({
        amount:
          (incomeAmounts.get(currency) ?? 0n) -
          (expenseAmounts.get(currency) ?? 0n),
        currency,
      }));
      return { month, income, expense, net };
    }),
  );
}

// Computes (income - expense) / income in basis points; zero income is undefined.
export function savingsRateBp(
  income: Money,
  expense: Money,
): Result<bigint | null> {
  if (income.currency !== expense.currency) {
    return err({
      code: "CURRENCY_MISMATCH",
      leftCurrency: income.currency,
      rightCurrency: expense.currency,
    });
  }
  if (income.amount <= 0n) return ok(null);
  const net = income.amount - expense.amount;
  return ratioBp({ amount: net, currency: income.currency }, income);
}
