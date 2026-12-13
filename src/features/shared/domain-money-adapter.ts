import type { Money as LegacyMoney } from "@/features/shared/types";
import { fromInteger, toNumberForDisplay, unwrapOrThrow } from "@/lib/money";
import type { Money } from "@/lib/money";

// Bridges safe legacy fixture integers into the bigint domain and back at the UI edge.
export function toDomainMoney(value: LegacyMoney): Money {
  return fromInteger(value.amount, value.currency);
}

export function toLegacyMoney(value: Money): LegacyMoney {
  if (value.currency !== "IRT") {
    throw new TypeError("The current legacy UI only supports IRT money.");
  }
  return {
    amount: unwrapOrThrow(toNumberForDisplay(value)),
    currency: "IRT",
  };
}
