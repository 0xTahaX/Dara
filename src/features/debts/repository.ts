import { MOCK_DEBTS } from "./mock-data";
import type { Debt, DebtChargeType, DebtDirection } from "./types";

export type DebtDetailsInput = {
  direction: DebtDirection;
  counterparty: string;
  principalMinor: string;
  dueDate: string | null;
  reminderDays: number | null;
  note: string | null;
  rateBasisPoints: number | null;
};
export type DebtCreateInput = DebtDetailsInput;
export type DebtChargeInput = {
  debtId: string;
  chargeType: DebtChargeType;
  amountMinor: string;
  chargedOn: string;
  note: string | null;
};
export type DebtPaymentInput = {
  debtId: string;
  amountMinor: string;
  accountId: string;
  paidOn: string;
  idempotencyKey: string;
};

export interface DebtsRepository {
  list(today: string): Promise<Debt[]>;
  create(input: DebtCreateInput): Promise<string>;
  update(debtId: string, input: DebtDetailsInput): Promise<string>;
  addCharge(input: DebtChargeInput): Promise<string>;
  voidCharge(chargeId: string, reason: string): Promise<string>;
  pay(
    input: DebtPaymentInput,
  ): Promise<{ paymentId: string; transactionId: string }>;
  voidPayment(
    paymentId: string,
    reason: string,
  ): Promise<{ paymentId: string; transactionId: string }>;
  archive(debtId: string, reason: string): Promise<string>;
}

function cloneDebt(debt: Debt): Debt {
  return {
    ...debt,
    totalAmount: { ...debt.totalAmount },
    charges: (debt.charges ?? []).map((charge) => ({
      ...charge,
      amount: { ...charge.amount },
    })),
    payments: debt.payments.map((payment) => ({
      ...payment,
      amount: { ...payment.amount },
    })),
  };
}

// Deterministic, process-local behavior for the guarded E2E mock resolver only.
export class MockDebtsRepository implements DebtsRepository {
  private rows: Debt[] = MOCK_DEBTS.map((debt) => ({
    ...debt,
    charges: [],
    payments: debt.payments.map((payment) => ({
      ...payment,
      status: "active",
    })),
  }));
  private retries = new Map<
    string,
    {
      fingerprint: string;
      result: { paymentId: string; transactionId: string };
    }
  >();

  async list() {
    return this.rows.map(cloneDebt);
  }

  async create(input: DebtCreateInput) {
    const id = crypto.randomUUID();
    this.rows.unshift({
      id,
      ...inputToDebt(input),
      totalAmount: {
        amount: Number(BigInt(input.principalMinor)),
        currency: "IRT",
      },
      payments: [],
      charges: [],
      archivedAt: null,
      archiveReason: null,
    });
    return id;
  }

  async update(debtId: string, input: DebtDetailsInput) {
    const debt = this.getDebt(debtId);
    if (
      (debt.charges ?? []).some((charge) => charge.status === "active") ||
      debt.payments.some((payment) => payment.status === "active")
    ) {
      if (
        debt.direction !== input.direction ||
        debt.totalAmount.amount !== Number(BigInt(input.principalMinor))
      )
        throw new Error("DEBT_LOCKED_AFTER_ACTIVITY");
    }
    Object.assign(debt, inputToDebt(input), {
      totalAmount: {
        amount: Number(BigInt(input.principalMinor)),
        currency: "IRT",
      },
    });
    return debtId;
  }

  async addCharge(input: DebtChargeInput) {
    const debt = this.getDebt(input.debtId);
    if (debt.archivedAt) throw new Error("DEBT_ARCHIVED");
    const id = crypto.randomUUID();
    debt.charges = [
      ...(debt.charges ?? []),
      {
        id,
        type: input.chargeType,
        date: input.chargedOn,
        amount: { amount: Number(BigInt(input.amountMinor)), currency: "IRT" },
        note: input.note,
        status: "active",
        voidedAt: null,
        voidReason: null,
      },
    ];
    return id;
  }

  async voidCharge(chargeId: string, reason: string) {
    for (const debt of this.rows) {
      const charge = debt.charges?.find((item) => item.id === chargeId);
      if (charge) {
        if (charge.status === "void") throw new Error("ALREADY_VOID");
        charge.status = "void";
        charge.voidReason = reason;
        charge.voidedAt = new Date(0).toISOString();
        return chargeId;
      }
    }
    throw new Error("CHARGE_NOT_FOUND");
  }

  async pay(input: DebtPaymentInput) {
    const fingerprint = JSON.stringify(input);
    const prior = this.retries.get(input.idempotencyKey);
    if (prior) {
      if (prior.fingerprint !== fingerprint)
        throw new Error("IDEMPOTENCY_KEY_REUSED");
      return prior.result;
    }
    const debt = this.getDebt(input.debtId);
    if (debt.archivedAt) throw new Error("DEBT_ARCHIVED");
    const paymentId = crypto.randomUUID();
    const transactionId = crypto.randomUUID();
    debt.payments.push({
      id: paymentId,
      date: input.paidOn,
      amount: { amount: Number(BigInt(input.amountMinor)), currency: "IRT" },
      accountId: input.accountId,
      transactionId,
      status: "active",
    });
    const result = { paymentId, transactionId };
    this.retries.set(input.idempotencyKey, { fingerprint, result });
    return result;
  }

  async voidPayment(paymentId: string, reason: string) {
    for (const debt of this.rows) {
      const payment = debt.payments.find((item) => item.id === paymentId);
      if (payment) {
        if (payment.status === "void") throw new Error("ALREADY_VOID");
        payment.status = "void";
        payment.voidReason = reason;
        payment.voidedAt = new Date(0).toISOString();
        return { paymentId, transactionId: payment.transactionId ?? "" };
      }
    }
    throw new Error("PAYMENT_NOT_FOUND");
  }

  async archive(debtId: string, reason: string) {
    const debt = this.getDebt(debtId);
    if (debt.archivedAt) throw new Error("DEBT_ARCHIVED");
    debt.archivedAt = new Date(0).toISOString();
    debt.archiveReason = reason;
    return debtId;
  }

  private getDebt(id: string) {
    const debt = this.rows.find((item) => item.id === id);
    if (!debt) throw new Error("DEBT_NOT_FOUND");
    return debt;
  }
}

function inputToDebt(input: DebtDetailsInput) {
  return {
    direction: input.direction,
    counterparty: input.counterparty,
    dueDate: input.dueDate,
    reminderDays: input.reminderDays,
    note: input.note,
    rateBasisPoints: input.rateBasisPoints,
  };
}

export const debtsRepository: DebtsRepository = new MockDebtsRepository();
