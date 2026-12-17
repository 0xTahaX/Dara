// MOCK DATA - replaced by Supabase in Phase 8
import type { Account } from "./types";

export const MOCK_ACCOUNTS: Account[] = [
  {
    id: "bank-main",
    name: "حساب بانکی ملی",
    type: "bank",
    institution: "بانک ملی",
    currency: "IRT",
    openingBalance: { amount: 18_000_000, currency: "IRT" },
  },
  {
    id: "bank-reserve",
    name: "حساب بانکی آینده",
    type: "bank",
    institution: "بانک آینده",
    currency: "IRT",
    openingBalance: { amount: 10_000_000, currency: "IRT" },
  },
  {
    id: "wallet",
    name: "کیف پول دیجیتال",
    type: "wallet",
    currency: "IRT",
    openingBalance: { amount: 1_200_000, currency: "IRT" },
  },
  {
    id: "cash",
    name: "وجه نقد",
    type: "cash",
    currency: "IRT",
    openingBalance: { amount: 2_400_000, currency: "IRT" },
  },
];
