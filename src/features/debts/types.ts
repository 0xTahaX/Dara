import type { Money } from "@/features/shared/types";

export type DebtDirection = "i_owe" | "owed_to_me";
export type DebtStatus = "active" | "overdue" | "paid";

export type DebtPayment = {
  id: string;
  date: string;
  amount: Money;
};

export type Debt = {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  totalAmount: Money;
  dueDate: string;
  note?: string;
  payments: DebtPayment[];
};

export type DebtSummaryItem = {
  debt: Debt;
  paid: Money;
  remaining: Money;
  status: DebtStatus;
};

export type DebtOverview = {
  items: DebtSummaryItem[];
  totalIOwe: Money;
  totalOwedToMe: Money;
  overdueCount: number;
  dueInNext30Days: number;
};
