// SAMPLE ONLY: debt entries and payment histories are not persisted or linked to accounts.
import type { Debt } from "./types";

const money = (amount: number) => ({ amount, currency: "IRT" as const });

export const MOCK_DEBTS: Debt[] = [
  {
    id: "debt-family",
    direction: "i_owe",
    counterparty: "دوست نمونه",
    totalAmount: money(18_400_000),
    dueDate: "2027-01-18",
    note: "قرض دوستانهٔ نمایشی",
    payments: [
      { id: "payment-family-1", date: "2026-11-12", amount: money(3_600_000) },
    ],
  },
  {
    id: "debt-store",
    direction: "i_owe",
    counterparty: "فروشگاه نمونه",
    totalAmount: money(9_750_000),
    dueDate: "2026-11-21",
    note: "تسویهٔ نمونه",
    payments: [],
  },
  {
    id: "owed-cousin",
    direction: "owed_to_me",
    counterparty: "همکار نمونه",
    totalAmount: money(7_250_000),
    dueDate: "2026-12-29",
    payments: [
      { id: "payment-owed-1", date: "2026-12-01", amount: money(1_250_000) },
    ],
  },
  {
    id: "owed-paid",
    direction: "owed_to_me",
    counterparty: "آشنای نمونه",
    totalAmount: money(2_800_000),
    dueDate: "2026-12-07",
    payments: [
      { id: "payment-owed-2", date: "2026-12-03", amount: money(2_800_000) },
    ],
  },
];
