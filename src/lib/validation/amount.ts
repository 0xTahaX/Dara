import { z } from "zod";

// Validates whole-number form amounts while retaining exact large integer values.
export function integerAmountSchema({
  allowZero = false,
  requiredMessage,
  positiveMessage,
}: {
  allowZero?: boolean;
  requiredMessage: string;
  positiveMessage: string;
}) {
  return z
    .union([
      z
        .number()
        .int()
        .refine(Number.isSafeInteger, "مبلغ از محدودهٔ مجاز بیشتر است."),
      z.bigint(),
    ])
    .optional()
    .refine((value) => value !== undefined, requiredMessage)
    .refine(
      (value) =>
        value !== undefined &&
        (typeof value === "bigint"
          ? allowZero
            ? value >= 0n
            : value > 0n
          : allowZero
            ? value >= 0
            : value > 0),
      positiveMessage,
    );
}

export function toIntegerBigInt(value: number | bigint): bigint {
  return typeof value === "bigint" ? value : BigInt(value);
}
