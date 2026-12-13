import { describe, expect, it } from "vitest";
import type { Money } from "@/lib/money";
import {
  addPayment,
  getDebtOverview,
  getDebtStatus,
  getDebtRemaining,
} from "@/features/debts/domain";

const m = (amount: bigint, currency: "IRT" | "USD" = "IRT"): Money => ({
  amount,
  currency,
});
const debt = (overrides = {}) => ({
  id: "debt-a",
  direction: "i_owe" as const,
  counterparty: "نمونه",
  total: m(100n),
  dueDate: "2026-12-10",
  payments: [],
  ...overrides,
});

describe("debt domain", () => {
  it("adds partial and full payment records with idempotency and overpayment guards", () => {
    const initial = debt();
    const partial = addPayment(initial, {
      id: "p1",
      date: "2026-12-10",
      amount: m(40n),
    });
    expect(partial).toMatchObject({
      ok: true,
      value: { payments: [{ id: "p1" }] },
    });
    if (!partial.ok) return;
    expect(getDebtRemaining(partial.value)).toEqual({
      ok: true,
      value: m(60n),
    });
    expect(
      addPayment(partial.value, {
        id: "p1",
        date: "2026-12-10",
        amount: m(1n),
      }),
    ).toMatchObject({ ok: false, error: { code: "DUPLICATE_PAYMENT" } });
    expect(
      addPayment(initial, { id: "zero", date: "2026-12-10", amount: m(0n) }),
    ).toMatchObject({ ok: false, error: { code: "ZERO_AMOUNT" } });
    expect(
      addPayment(initial, { id: "over", date: "2026-12-10", amount: m(101n) }),
    ).toMatchObject({ ok: false, error: { code: "OVERPAYMENT" } });
    const full = addPayment(partial.value, {
      id: "p2",
      date: "2026-12-11",
      amount: m(60n),
    });
    expect(full).toMatchObject({
      ok: true,
      value: { payments: [{ id: "p1" }, { id: "p2" }] },
    });
    if (full.ok) {
      expect(getDebtStatus(full.value, "2026-12-12")).toEqual({
        ok: true,
        value: "paid",
      });
      expect(
        addPayment(full.value, { id: "p3", date: "2026-12-12", amount: m(1n) }),
      ).toMatchObject({ ok: false, error: { code: "DEBT_ALREADY_PAID" } });
    }
  });

  it("treats due today as active and only earlier unpaid dates as overdue", () => {
    expect(
      getDebtStatus(debt({ dueDate: "2026-12-07" }), "2026-12-07"),
    ).toEqual({ ok: true, value: "active" });
    expect(
      getDebtStatus(debt({ dueDate: "2026-12-06" }), "2026-12-07"),
    ).toEqual({ ok: true, value: "overdue" });
  });

  it("keeps all direction totals grouped by currency and counts the inclusive 30-day window", () => {
    const debts = [
      debt({ id: "irt-owe", dueDate: "2027-01-06" }),
      debt({ id: "usd-owe", total: m(50n, "USD"), dueDate: "2027-01-07" }),
      debt({
        id: "owed",
        direction: "owed_to_me",
        total: m(25n),
        dueDate: "2026-12-08",
      }),
      debt({ id: "late", dueDate: "2026-12-06" }),
    ];
    const overview = getDebtOverview(debts, "2026-12-07");
    expect(overview).toMatchObject({
      ok: true,
      value: {
        totalIOwe: [m(200n), m(50n, "USD")],
        totalOwedToMe: [m(25n)],
        overdueCount: 1,
        dueInNext30Days: 2,
      },
    });
  });

  it("returns empty per-currency totals for empty debts", () => {
    expect(getDebtOverview([], "2026-12-07")).toEqual({
      ok: true,
      value: {
        items: [],
        totalIOwe: [],
        totalOwedToMe: [],
        overdueCount: 0,
        dueInNext30Days: 0,
      },
    });
  });
});
