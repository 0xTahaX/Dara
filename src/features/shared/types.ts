import type { CurrencyCode } from "@/lib/money/currencies";

export type Currency = CurrencyCode;

export type Money = {
  amount: number;
  currency: Currency;
};
