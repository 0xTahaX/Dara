import { describe, expect, it } from "vitest";
import type { Account } from "@/features/accounts/types";
import type { Transaction } from "@/features/transactions/types";
import { serializeTransactionsCsv } from "@/features/transactions/csv-export";

const accounts: Account[] = [
  {
    id: "account-1",
    name: "حساب «اصلی»",
    type: "bank",
    currency: "IRT",
    openingBalance: { amount: 1000, currency: "IRT" },
  },
  {
    id: "account-2",
    name: "کیف پول",
    type: "wallet",
    currency: "IRT",
    openingBalance: { amount: 0, currency: "IRT" },
  },
];

const rows: Transaction[] = [
  {
    id: "transaction-1",
    type: "expense",
    status: "active",
    date: "2026-12-07",
    description: '=HYPERLINK("https://example.invalid")',
    accountId: "account-1",
    categoryId: "category-1",
    amount: { amount: 12500, currency: "IRT" },
  },
  {
    id: "transaction-2",
    type: "transfer",
    status: "void",
    date: "2026-12-06",
    description: "انتقال، توضیح",
    fromAccountId: "account-1",
    toAccountId: "account-2",
    amount: { amount: 500, currency: "IRT" },
  },
];

describe("current-page transaction CSV export", () => {
  it("keeps exact minor-unit amounts, Unicode, and transfer labels", () => {
    const csv = serializeTransactionsCsv(rows, accounts, []);
    expect(csv.startsWith('\uFEFF"date"')).toBe(true);
    expect(csv).toContain('"12500","IRT","حساب «اصلی»",""');
    expect(csv).toContain(
      '"انتقال، توضیح","500","IRT","حساب «اصلی» → کیف پول",""',
    );
  });

  it("quotes delimiters and neutralizes spreadsheet formula prefixes", () => {
    const csv = serializeTransactionsCsv(rows.slice(0, 1), accounts, []);
    expect(csv).toContain('\'=HYPERLINK(""https://example.invalid"")');
    expect(csv).toContain("\r\n");
  });
});
