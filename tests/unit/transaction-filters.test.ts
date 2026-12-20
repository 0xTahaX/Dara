import { describe, expect, it } from "vitest";
import { parseTransactionFilterQuery } from "@/features/transactions/filter-query";
import { MockTransactionsRepository } from "@/features/transactions/repository";
import { paginateTransactionRows } from "@/features/transactions/pagination";

describe("transaction query parsing and bounded paging", () => {
  it("accepts only recognized values and defaults malformed filters safely", () => {
    expect(
      parseTransactionFilterQuery({
        type: "expense",
        page: "3",
        from: "2026-01-01",
        to: "2026-01-31",
        q: "خوراک",
      }),
    ).toEqual({
      type: "expense",
      page: 3,
      from: "2026-01-01",
      to: "2026-01-31",
      q: "خوراک",
    });
    expect(
      parseTransactionFilterQuery({
        type: "delete",
        page: "-2",
        from: "bad",
        q: "x".repeat(120),
      }),
    ).toEqual({ page: 1 });
  });

  it("slices server-side rows into 25-item pages with a stable total", () => {
    const items = Array.from({ length: 61 }, (_, index) => index);
    expect(paginateTransactionRows(items, 1)).toEqual({
      items: items.slice(0, 25),
      page: 1,
      pageSize: 25,
      total: 61,
    });
    expect(paginateTransactionRows(items, 3)).toEqual({
      items: items.slice(50, 75),
      page: 3,
      pageSize: 25,
      total: 61,
    });
  });

  it("returns a stable 25-row page and filters before slicing", async () => {
    const repo = new MockTransactionsRepository();
    const result = await repo.page({ page: 2, pageSize: 100, type: "expense" });
    expect(result.pageSize).toBe(25);
    expect(result.items.length).toBeLessThanOrEqual(25);
    expect(result.items.every((tx) => tx.type === "expense")).toBe(true);
    expect(result.total).toBeGreaterThanOrEqual(result.items.length);
  });

  it("returns at most five recent mock transactions in date order", async () => {
    const repo = new MockTransactionsRepository();
    const allTransactions = await repo.list();
    const recent = await repo.recent();

    expect(recent).toHaveLength(Math.min(5, allTransactions.length));
    expect(recent).toEqual(
      [...allTransactions]
        .sort((left, right) => right.date.localeCompare(left.date))
        .slice(0, 5),
    );
  });
});
