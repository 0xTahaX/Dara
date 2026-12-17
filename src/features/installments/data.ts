import type { Account } from "@/features/accounts/types";
import type { Installment, InstallmentPayment, InstallmentPlan } from "./types";

export type InstallmentScheduleRow = {
  sequenceNo: number;
  dueDate: string;
  amountMinor: string;
};

export type InstallmentSnapshot = {
  plans: InstallmentPlan[];
  installments: Installment[];
  payments: InstallmentPayment[];
  accounts: Account[];
};

export type CreateInstallmentPlanInput = {
  title: string;
  store: string;
  note: string | null;
  totalMinor: string;
  prepaymentMinor: string;
  installmentCount: number;
  intervalMonths: number;
  firstDueDate: string;
  prepaymentAccountId: string | null;
  prepaymentPaidOn: string;
  idempotencyKey: string;
  schedule: InstallmentScheduleRow[];
};

export interface InstallmentsDataRepository {
  load(today: string): Promise<InstallmentSnapshot>;
  createPlan(input: CreateInstallmentPlanInput): Promise<string>;
  pay(input: {
    installmentId: string;
    amountMinor: string;
    accountId: string;
    paidOn: string;
    idempotencyKey: string;
  }): Promise<string>;
  voidPayment(paymentId: string, reason: string): Promise<string>;
  cancelPlan(planId: string, reason: string): Promise<string>;
  updateDetails(input: {
    planId: string;
    title: string;
    store: string;
    note: string | null;
  }): Promise<string>;
  updateSchedule(input: {
    planId: string;
    totalMinor: string;
    installmentCount: number;
    intervalMonths: number;
    firstDueDate: string;
    schedule: InstallmentScheduleRow[];
  }): Promise<string>;
}
