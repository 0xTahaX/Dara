import { describe, expect, it } from "vitest";
import {
  getJalaliMonthLength,
  jalaliToIsoDate,
  isIsoDate,
} from "@/lib/format/jalali-date";
import {
  accountBalance,
  amendTransaction,
  expenseBreakdown,
  monthlySeries,
  periodTotals,
  savingsRateBp,
  totalBalancesByCurrency,
  validateTransaction,
  validateTransfer,
  voidTransaction,
} from "@/lib/ledger";
import type {
  LedgerAccount,
  LedgerTransaction,
  LedgerTransfer,
} from "@/lib/ledger";
import { convertTotalsToBase } from "@/lib/money";

const m = (amount: bigint, currency: "IRT" | "USD" = "IRT") => ({
  amount,
  currency,
});
const account = (
  id: string,
  amount: bigint,
  currency: "IRT" | "USD" = "IRT",
): LedgerAccount => ({
  id,
  currency,
  openingBalance: m(amount, currency),
});
const income = (
  id: string,
  date: string,
  amount: bigint,
  accountId = "a",
  currency: "IRT" | "USD" = "IRT",
): LedgerTransaction => ({
  id,
  type: "income",
  status: "active",
  date,
  amount: m(amount, currency),
  accountId,
  categoryId: "salary",
});
const expense = (
  id: string,
  date: string,
  amount: bigint,
  categoryId = "food",
  accountId = "a",
  currency: "IRT" | "USD" = "IRT",
): LedgerTransaction => ({
  id,
  type: "expense",
  status: "active",
  date,
  amount: m(amount, currency),
  accountId,
  categoryId,
});
const transfer = (
  id: string,
  amount: bigint,
  fromAccountId = "a",
  toAccountId = "b",
  currency: "IRT" | "USD" = "IRT",
): LedgerTransfer => ({
  id,
  type: "transfer",
  status: "active",
  date: "2026-10-15",
  amount: m(amount, currency),
  fromAccountId,
  toAccountId,
});

function value<T>(
  result: { ok: true; value: T } | { ok: false; error: { code: string } },
): T {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe("pure ledger logic", () => {
  it("applies active income, expense, and transfers without double-counting transfer totals", () => {
    const accounts = [account("a", 1_000n), account("b", 40n)];
    const ledger: LedgerTransaction[] = [
      income("inc", "2026-10-15", 200n),
      expense("exp", "2026-10-15", 50n),
      transfer("move", 100n),
      {
        ...expense("void-exp", "2026-10-15", 900n),
        status: "void",
        voidedAt: "2026-10-16T11:00:00Z",
      },
    ];
    expect(value(accountBalance(accounts[0]!, ledger))).toEqual(m(1_050n));
    expect(value(accountBalance(accounts[1]!, ledger))).toEqual(m(140n));
    expect(value(totalBalancesByCurrency(accounts, ledger))).toEqual([
      m(1_190n),
    ]);

    const beforeTransfer = value(totalBalancesByCurrency(accounts, []));
    const afterTransfer = value(
      totalBalancesByCurrency(accounts, [transfer("only-move", 75n)]),
    );
    expect(afterTransfer).toEqual(beforeTransfer);
    expect(
      value(accountBalance(accounts[0]!, [transfer("only-move", 75n)])),
    ).toEqual(m(925n));
    expect(
      value(accountBalance(accounts[1]!, [transfer("only-move", 75n)])),
    ).toEqual(m(115n));
  });

  it("validates transaction fields, same-currency transfers, and source overdrafts", () => {
    const accounts = [
      account("a", 20n),
      account("b", 10n),
      account("foreign", 2n, "USD"),
    ];
    const invalid: LedgerTransaction = {
      ...expense("invalid", "2026-02-30", 0n),
      amount: m(0n),
    };
    expect(validateTransaction(invalid, accounts)).toMatchObject({
      ok: false,
      error: { code: "INVALID_DATE", field: "date" },
    });
    expect(
      validateTransaction(expense("zero", "2026-10-15", 0n), accounts),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_AMOUNT", field: "amount" },
    });
    expect(
      validateTransaction(expense("negative", "2026-10-15", -1n), accounts),
    ).toMatchObject({
      ok: false,
      error: { code: "INVALID_AMOUNT", field: "amount" },
    });
    expect(
      validateTransaction(
        expense("wrong-currency", "2026-10-15", 2n, "food", "a", "USD"),
        accounts,
      ),
    ).toMatchObject({
      ok: false,
      error: { code: "CURRENCY_MISMATCH", field: "amount" },
    });
    expect(
      validateTransaction(transfer("same", 1n, "a", "a"), accounts),
    ).toMatchObject({
      ok: false,
      error: { code: "TRANSFER_SAME_ACCOUNT", field: "toAccountId" },
    });
    expect(
      validateTransaction(transfer("fx", 1n, "a", "foreign"), accounts),
    ).toMatchObject({
      ok: false,
      error: { code: "CROSS_CURRENCY_TRANSFER_UNSUPPORTED" },
    });
    expect(
      validateTransfer(transfer("too-much", 21n), accounts, []),
    ).toMatchObject({
      ok: false,
      error: { code: "INSUFFICIENT_FUNDS", field: "amount" },
    });
    expect(
      validateTransfer(transfer("allowed", 21n), accounts, [], {
        allowNegativeBalance: true,
      }).ok,
    ).toBe(true);
  });

  it("voids immutably, excludes void rows, rejects double void and supports amend-as-void-plus-create", () => {
    const accounts = [account("a", 100n)];
    const old = expense("old", "2026-10-15", 50n);
    const voided = value(voidTransaction(old, "2026-10-16T11:00:00Z"));
    expect(old.status).toBe("active");
    expect(voided).not.toBe(old);
    expect(voided).toMatchObject({
      status: "void",
      voidedAt: "2026-10-16T11:00:00Z",
    });
    expect(voidTransaction(voided, "2026-10-17T00:00:00Z")).toMatchObject({
      ok: false,
      error: { code: "ALREADY_VOID" },
    });
    expect(voidTransaction(old, "2026-02-30T00:00:00Z")).toMatchObject({
      ok: false,
      error: { code: "INVALID_DATETIME", field: "voidedAt" },
    });
    expect(value(accountBalance(accounts[0]!, [voided]))).toEqual(m(100n));
    expect(
      value(periodTotals([voided], { from: "2026-10-15", to: "2026-10-15" })),
    ).toEqual({
      income: [],
      expense: [],
      net: [],
    });

    const amendment = value(
      amendTransaction(
        old,
        expense("new", "2026-10-15", 75n),
        "2026-10-16T11:00:00Z",
        accounts,
      ),
    );
    expect(
      value(
        accountBalance(accounts[0]!, [
          amendment.previous,
          amendment.replacement,
        ]),
      ),
    ).toEqual(m(25n));
  });

  it("totals inclusive ISO date ranges once, separates currencies, ignores transfers and rejects duplicate IDs", () => {
    const rows: LedgerTransaction[] = [
      income("start", "2024-02-29", 10n),
      expense("end", "2024-03-01", 3n),
      income("usd", "2024-03-01", 250n, "usd-account", "USD"),
      transfer("transfer", 5n),
      { ...expense("void", "2024-03-01", 100n), status: "void" },
    ];
    const totals = value(
      periodTotals(rows, { from: "2024-02-29", to: "2024-03-01" }),
    );
    expect(totals.income).toEqual([m(10n), m(250n, "USD")]);
    expect(totals.expense).toEqual([m(3n)]);
    expect(totals.net).toEqual([m(7n), m(250n, "USD")]);
    expect(
      value(
        totalBalancesByCurrency(
          [account("a", 7n), account("usd", 250n, "USD")],
          [],
        ),
      ),
    ).toEqual([m(7n), m(250n, "USD")]);
    expect(
      periodTotals([rows[0]!, expense("start", "2024-02-29", 10n)], {
        from: "2024-02-29",
        to: "2024-02-29",
      }),
    ).toMatchObject({
      ok: false,
      error: { code: "DUPLICATE_TRANSACTION_ID" },
    });
    expect(isIsoDate("2024-02-29")).toBe(true);
  });

  it("breaks expenses down by category per currency with exact percentages", () => {
    const result = value(
      expenseBreakdown(
        [
          expense("food-1", "2026-10-15", 1n),
          expense("home-1", "2026-10-15", 2n, "home"),
          expense("usd-1", "2026-10-15", 4n, "food", "a", "USD"),
          { ...expense("void-expense", "2026-10-15", 500n), status: "void" },
        ],
        { from: "2026-10-15", to: "2026-10-15" },
      ),
    );
    const irtShares = result.filter((item) => item.amount.currency === "IRT");
    const usdShares = result.filter((item) => item.amount.currency === "USD");
    expect(irtShares.reduce((sum, item) => sum + item.percentageBp, 0n)).toBe(
      10_000n,
    );
    expect(usdShares).toEqual([
      { categoryId: "food", amount: m(4n, "USD"), percentageBp: 10_000n },
    ]);
    expect(
      value(expenseBreakdown([], { from: "2026-10-15", to: "2026-10-15" })),
    ).toEqual([]);
  });

  it("groups date-only transactions across Jalali boundaries and leap years", () => {
    expect(getJalaliMonthLength(1403, 12)).toBe(30);
    expect(getJalaliMonthLength(1404, 12)).toBe(29);
    const leapEsfand30 = jalaliToIsoDate({ year: 1403, month: 12, day: 30 });
    const newYear = jalaliToIsoDate({ year: 1404, month: 1, day: 1 });
    const series = value(
      monthlySeries(
        [
          income("leap-last-day", leapEsfand30, 10n),
          income("nowruz", newYear, 20n),
          income("gregorian-leap", "2024-02-29", 30n),
          { ...expense("void-month", "2024-02-29", 900n), status: "void" },
        ],
        { from: "2024-02-29", to: newYear },
      ),
    );
    expect(series.map((item) => item.month)).toEqual([
      "1402-12",
      "1403-01",
      "1403-02",
      "1403-03",
      "1403-04",
      "1403-05",
      "1403-06",
      "1403-07",
      "1403-08",
      "1403-09",
      "1403-10",
      "1403-11",
      "1403-12",
      "1404-01",
    ]);
    expect(series.find((item) => item.month === "1403-12")?.income).toEqual([
      m(10n),
    ]);
    expect(series.find((item) => item.month === "1404-01")?.income).toEqual([
      m(20n),
    ]);
  });

  it("calculates signed savings rates in integer basis points and handles zero income", () => {
    expect(value(savingsRateBp(m(3n), m(1n)))).toBe(6666n);
    expect(value(savingsRateBp(m(3n), m(5n)))).toBe(-6667n);
    expect(value(savingsRateBp(m(0n), m(0n)))).toBeNull();
    expect(savingsRateBp(m(1n), m(1n, "USD"))).toMatchObject({
      ok: false,
      error: { code: "CURRENCY_MISMATCH" },
    });
  });

  it("requires explicit FX for any helper that converts a multi-currency account total", () => {
    const totals = [m(5n), m(100n, "USD")];
    expect(convertTotalsToBase(totals, "IRT", [])).toMatchObject({
      ok: false,
      error: { code: "MISSING_EXCHANGE_RATES" },
    });
  });
});
