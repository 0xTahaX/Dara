import { mulDecimal } from "@/lib/money";
import type { Money, Result } from "@/lib/money";

function decimalParts(value: string) {
  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/.exec(value);
  if (!match) return null;
  const fraction = match[2] ?? "";
  return {
    coefficient: BigInt(`${match[1]}${fraction}`),
    scale: fraction.length,
  };
}

function scaleDecimal(value: string, extraScale: number): string | null {
  const parsed = decimalParts(value);
  if (!parsed) return null;
  const digits = parsed.coefficient.toString();
  const scale = parsed.scale + extraScale;
  if (scale === 0) return digits;
  const padded = digits.padStart(scale + 1, "0");
  const split = padded.length - scale;
  return `${padded.slice(0, split)}.${padded.slice(split)}`;
}

/** Multiplies an exact provider decimal by a quantity, rounding once to IRT. */
export function calculateAssetValueFromQuote(
  price: string,
  quantity: string,
): Result<Money> | null {
  const priceParts = decimalParts(price);
  const quantityParts = decimalParts(quantity);
  if (
    !priceParts ||
    !quantityParts ||
    priceParts.coefficient <= 0n ||
    quantityParts.coefficient <= 0n
  ) {
    return null;
  }
  const exactFactor = scaleDecimal(quantity, priceParts.scale);
  if (!exactFactor) return null;
  return mulDecimal(
    { amount: priceParts.coefficient, currency: "IRT" },
    exactFactor,
    "half_up",
  );
}
