// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TransactionActions } from "@/features/transactions/transactions-page-client";
import { voidTransactionAction } from "@/app/actions/ledger";
import type { Transaction } from "@/features/transactions/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn() }) }));
vi.mock("@/app/actions/ledger", () => ({
  voidTransactionAction: vi.fn().mockResolvedValue({ ok: true, id: "txn" }),
  amendTransactionAction: vi
    .fn()
    .mockResolvedValue({ ok: true, id: "txn-new" }),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const transaction: Transaction = {
  id: "a8000000-1111-4111-8111-111111111111",
  type: "expense",
  status: "active",
  date: "2026-12-07",
  amount: { amount: 250, currency: "IRT" },
  description: "خرید نمونه",
  accountId: "b8000000-1111-4111-8111-111111111111",
  categoryId: "c8000000-1111-4111-8111-111111111111",
};

describe("transaction row actions", () => {
  it("offers void only for a real active transaction", async () => {
    const user = userEvent.setup();
    render(
      <TransactionActions
        transaction={transaction}
        isMockData={false}
        accounts={[]}
        categories={[]}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "گزینه‌های خرید نمونه" }),
    );
    expect(
      screen.getByRole("menuitem", { name: "ابطال تراکنش" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "ویرایش تراکنش" }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/حذف/)).not.toBeInTheDocument();
    await user.click(screen.getByRole("menuitem", { name: "ابطال تراکنش" }));
    expect(vi.mocked(voidTransactionAction)).toHaveBeenCalledWith({
      transactionId: transaction.id,
    });
  });

  it("does not expose a mutation for sample or already-void records", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <TransactionActions
        transaction={transaction}
        isMockData
        accounts={[]}
        categories={[]}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "گزینه‌های خرید نمونه" }),
    );
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
    await user.keyboard("{Escape}");
    rerender(
      <TransactionActions
        transaction={{ ...transaction, status: "void" }}
        isMockData={false}
        accounts={[]}
        categories={[]}
      />,
    );
    await user.click(
      screen.getByRole("button", { name: "گزینه‌های خرید نمونه" }),
    );
    expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
  });
});
