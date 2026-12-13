import { MOCK_DEBTS } from "./mock-data";
import type { Debt } from "./types";

export interface DebtsRepository {
  list(): Promise<Debt[]>;
}

// Clones sample debts and histories behind a future-swappable repository.
export class MockDebtsRepository implements DebtsRepository {
  async list() {
    return MOCK_DEBTS.map((debt) => ({
      ...debt,
      totalAmount: { ...debt.totalAmount },
      payments: debt.payments.map((payment) => ({
        ...payment,
        amount: { ...payment.amount },
      })),
    }));
  }
}

export const debtsRepository: DebtsRepository = new MockDebtsRepository();
