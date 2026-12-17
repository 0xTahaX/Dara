import {
  MOCK_INSTALLMENTS,
  MOCK_INSTALLMENT_PAYMENTS,
  MOCK_INSTALLMENT_PLANS,
} from "./mock-data";
import type { Installment, InstallmentPayment, InstallmentPlan } from "./types";
import { MOCK_ACCOUNTS } from "@/features/accounts/mock-data";
import type { InstallmentsDataRepository } from "./data";
import type { InstallmentSnapshot } from "./data";

export interface InstallmentsRepository {
  listPlans(): Promise<InstallmentPlan[]>;
  listInstallments(): Promise<Installment[]>;
  listPayments(): Promise<InstallmentPayment[]>;
}

// Supplies cloned mock plan, schedule, and payment records behind one interface.
export class MockInstallmentsRepository
  implements InstallmentsRepository, InstallmentsDataRepository
{
  async load(): Promise<InstallmentSnapshot> {
    const [plans, installments, payments] = await Promise.all([
      this.listPlans(),
      this.listInstallments(),
      this.listPayments(),
    ]);
    return {
      plans,
      installments,
      payments,
      accounts: MOCK_ACCOUNTS.map((account) => ({ ...account })),
    };
  }

  async createPlan(): Promise<string> {
    throw new Error("حالت آزمایشی فقط‌خواندنی است.");
  }

  async pay(): Promise<string> {
    throw new Error("حالت آزمایشی فقط‌خواندنی است.");
  }

  async voidPayment(): Promise<string> {
    throw new Error("حالت آزمایشی فقط‌خواندنی است.");
  }

  async cancelPlan(): Promise<string> {
    throw new Error("حالت آزمایشی فقط‌خواندنی است.");
  }

  async updateDetails(): Promise<string> {
    throw new Error("حالت آزمایشی فقط‌خواندنی است.");
  }

  async updateSchedule(): Promise<string> {
    throw new Error("حالت آزمایشی فقط‌خواندنی است.");
  }

  async listPlans() {
    return MOCK_INSTALLMENT_PLANS.map((plan) => ({
      ...plan,
      totalAmount: { ...plan.totalAmount },
      prepayment: { ...plan.prepayment },
    }));
  }

  async listInstallments() {
    return MOCK_INSTALLMENTS.map((item) => ({
      ...item,
      amount: { ...item.amount },
      paidAmount: { ...item.paidAmount },
    }));
  }

  async listPayments() {
    return MOCK_INSTALLMENT_PAYMENTS.map((payment) => ({
      ...payment,
      amount: { ...payment.amount },
    }));
  }
}

export const installmentsRepository: InstallmentsRepository =
  new MockInstallmentsRepository();
