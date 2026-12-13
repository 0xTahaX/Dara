import { describe, expect, it } from "vitest";
import {
  getDebtOverview,
  getDebtSummaryItem,
  validateDebtPayment,
} from "@/features/debts/selectors";
import type { Debt } from "@/features/debts/types";

const debt = (overrides: Partial<Debt> = {}): Debt => ({
  id: "sample-debt",
  direction: "i_owe",
  counterparty: "نمونه",
  totalAmount: { amount: 1_000, currency: "IRT" },
  dueDate: "2026-12-07",
  payments: [],
  ...overrides,
});

describe("debt selectors", () => {
  it("keeps due-today active and makes past unpaid debts overdue using today", () => {
    expect(getDebtSummaryItem(debt(), "2026-12-07").status).toBe("active");
    expect(
      getDebtSummaryItem(debt({ dueDate: "2026-12-06" }), "2026-12-07").status,
    ).toBe("overdue");
    expect(
      getDebtSummaryItem(debt({ dueDate: "2026-12-06" }), "2026-12-06").status,
    ).toBe("active");
  });

  it("computes non-negative remaining and paid status", () => {
    const item = getDebtSummaryItem(
      debt({
        payments: [
          {
            id: "p",
            date: "2026-12-01",
            amount: { amount: 1_000, currency: "IRT" },
          },
        ],
      }),
      "2026-12-07",
    );
    expect(item.remaining.amount).toBe(0);
    expect(item.status).toBe("paid");
  });

  it("blocks zero, excessive, and post-settlement payments with Persian errors", () => {
    const item = debt();
    expect(validateDebtPayment(item, [], 0)).toContain("بیشتر از صفر");
    expect(validateDebtPayment(item, [], 1_001)).toContain("ماندهٔ بدهی");
    expect(
      validateDebtPayment(
        item,
        [
          {
            id: "p",
            date: "2026-12-01",
            amount: { amount: 1_000, currency: "IRT" },
          },
        ],
        1,
      ),
    ).toContain("کامل پرداخت");
    expect(validateDebtPayment(item, [], 1_000)).toBeUndefined();
  });

  it("counts next-month dues across the year boundary and excludes paid items", () => {
    const overview = getDebtOverview(
      [
        debt({ dueDate: "2027-01-04" }),
        debt({ id: "far", dueDate: "2027-02-15" }),
        debt({
          id: "paid",
          dueDate: "2026-12-08",
          payments: [
            {
              id: "p",
              date: "2026-12-01",
              amount: { amount: 1_000, currency: "IRT" },
            },
          ],
        }),
      ],
      "2026-12-20",
    );
    expect(overview.dueInNext30Days).toBe(1);
  });

  it("keeps amounts grouped by debt direction and handles no records", () => {
    const overview = getDebtOverview(
      [
        debt({
          totalAmount: { amount: 1_000, currency: "IRT" },
          payments: [
            {
              id: "p",
              date: "2026-12-01",
              amount: { amount: 200, currency: "IRT" },
            },
          ],
        }),
        debt({
          id: "owed",
          direction: "owed_to_me",
          totalAmount: { amount: 2_000, currency: "IRT" },
        }),
      ],
      "2026-12-07",
    );
    expect(overview.totalIOwe.amount).toBe(800);
    expect(overview.totalOwedToMe.amount).toBe(2_000);
    expect(getDebtOverview([], "2026-12-07").overdueCount).toBe(0);
  });
});
