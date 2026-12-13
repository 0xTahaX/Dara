import type { CurrencyCode } from "./currencies";

/** Amount is an integer count of the currency's smallest registered unit. */
export type Money = Readonly<{ amount: bigint; currency: CurrencyCode }>;

export type RoundingMode = "floor" | "ceil" | "half_up" | "half_even";
export type SerializedMoney = Readonly<{
  amount: string;
  currency: CurrencyCode;
}>;
