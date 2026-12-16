import type { Money } from "@/features/shared/types";

export type DebtDirection = "i_owe" | "owed_to_me";
export type DebtStatus = "active" | "overdue" | "paid";
export type DebtRecordStatus = "active" | "void";
export type DebtChargeType = "interest" | "fee" | "adjustment";

export type DebtCharge = {
  id: string;
  type: DebtChargeType;
  date: string;
  amount: Money;
  note: string | null;
  status: DebtRecordStatus;
  voidedAt: string | null;
  voidReason: string | null;
};

export type DebtPayment = {
  id: string;
  date: string;
  amount: Money;
  accountId?: string;
  transactionId?: string;
  status?: DebtRecordStatus;
  voidedAt?: string | null;
  voidReason?: string | null;
};

export type Debt = {
  id: string;
  direction: DebtDirection;
  counterparty: string;
  totalAmount: Money;
  dueDate: string | null;
  reminderDays?: number | null;
  rateBasisPoints?: number | null;
  note?: string | null;
  charges?: DebtCharge[];
  payments: DebtPayment[];
  archivedAt?: string | null;
  archiveReason?: string | null;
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
