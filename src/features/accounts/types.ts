import type { Money } from "@/features/shared/types";

export type AccountType = "cash" | "wallet" | "bank";

export type Account = {
  id: string;
  name: string;
  type: AccountType;
  institution?: string;
  currency: Money["currency"];
  openingBalance?: Money;
};

export type AccountSummary = {
  account: Account;
  balance: Money;
};
