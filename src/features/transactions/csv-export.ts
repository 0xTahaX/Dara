import type { Account } from "@/features/accounts/types";
import type { Category } from "@/features/categories/types";
import type { Transaction } from "./types";

function csvCell(value: string) {
  const safe = /^[=+@\-\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

// Serializes only the currently visible transaction page as a UTF-8 CSV.
export function serializeTransactionsCsv(
  transactions: Transaction[],
  accounts: Account[],
  categories: Category[],
) {
  const accountName = (id: string) =>
    accounts.find((account) => account.id === id)?.name ?? "";
  const categoryName = (id?: string) =>
    id ? (categories.find((category) => category.id === id)?.name ?? "") : "";
  const header = [
    "date",
    "type",
    "status",
    "description",
    "amount_minor",
    "currency",
    "account_or_transfer",
    "category",
  ];
  const rows = transactions.map((transaction) => {
    const account =
      transaction.type === "transfer"
        ? `${accountName(transaction.fromAccountId)} → ${accountName(transaction.toAccountId)}`
        : accountName(transaction.accountId);
    return [
      transaction.date,
      transaction.type,
      transaction.status,
      transaction.description,
      String(transaction.amount.amount),
      transaction.amount.currency,
      account,
      transaction.type === "transfer"
        ? ""
        : categoryName(transaction.categoryId),
    ];
  });
  return `\uFEFF${[header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n")}`;
}
