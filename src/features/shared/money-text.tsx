import { cn } from "@/lib/utils";
import type { Money } from "./types";
import { formatNumberFa } from "@/lib/format/numbers";
import { currencyDefinition } from "@/lib/money/currencies";
import { toDecimalString } from "@/lib/money/decimal";

// Displays the amount in an isolated LTR run and lets its unit wrap separately.
export function MoneyText({
  value,
  className,
  showPositiveSign = false,
}: {
  value: Money;
  className?: string;
  showPositiveSign?: boolean;
}) {
  return (
    <span
      dir="rtl"
      className={cn(
        "font-financial inline-flex max-w-full flex-wrap items-baseline gap-x-1",
        className,
      )}
    >
      <bdi dir="ltr" className="whitespace-nowrap">
        {showPositiveSign && value.amount > 0 ? "+" : ""}
        {formatNumberFa(
          toDecimalString({
            amount: BigInt(value.amount),
            currency: value.currency,
          }),
        )}
      </bdi>
      <span className="text-[0.78em] whitespace-nowrap">
        {currencyDefinition(value.currency).symbol}
      </span>
    </span>
  );
}
