import { formatNumberFa } from "@/lib/format/numbers";

const persianDigits = "۰۱۲۳۴۵۶۷۸۹";

// Converts Persian, Arabic-Indic, and Latin digit glyphs to ASCII digits.
export function normalizeMoneyDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => {
    const code = digit.charCodeAt(0);
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660);
  });
}

// Extracts a whole-number amount, returning undefined for an empty field.
export function parseMoneyInput(value: string): number | bigint | undefined {
  const digits = normalizeMoneyDigits(value).replace(/\D/g, "");
  if (!digits) return undefined;
  const amount = BigInt(digits);
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : amount;
}

export function formatMoneyInput(
  value: number | bigint | null | undefined,
): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new RangeError("Money input values must be safe integer amounts.");
  }
  if (value < 0) throw new RangeError("Money input cannot be negative.");
  return formatNumberFa(value);
}

// Produces a compact helper label without rounding the stored integer amount.
export function formatMoneyShort(value: number | bigint): string {
  const amount = BigInt(value);
  if (amount < 0n) return `−${formatMoneyShort(-amount)}`;
  if (amount < 1_000n) return `${formatNumberFa(amount)} تومان`;

  const units = [
    { divisor: 1_000_000_000_000n, label: "تریلیون" },
    { divisor: 1_000_000_000n, label: "میلیارد" },
    { divisor: 1_000_000n, label: "میلیون" },
    { divisor: 1_000n, label: "هزار" },
  ];
  const unitIndex = units.findIndex(({ divisor }) => amount >= divisor);
  let unit = units[unitIndex];
  let tenths = (amount * 10n + unit.divisor / 2n) / unit.divisor;
  if (tenths >= 10_000n && unitIndex > 0) {
    unit = units[unitIndex - 1];
    tenths = (amount * 10n + unit.divisor / 2n) / unit.divisor;
  }
  const whole = tenths / 10n;
  const fraction = tenths % 10n;
  const decimal = fraction ? `٫${persianDigits[Number(fraction)]}` : "";
  return `${formatNumberFa(whole)}${decimal} ${unit.label} تومان`;
}

export function countMoneyDigits(value: string): number {
  return normalizeMoneyDigits(value).replace(/\D/g, "").length;
}

// Maps a digit count back to a caret position after grouped formatting.
export function getMoneyCaretPosition(
  formatted: string,
  digitCount: number,
): number {
  if (digitCount === 0) return 0;
  let seen = 0;
  for (let index = 0; index < formatted.length; index += 1) {
    if (/[۰-۹0-9]/.test(formatted[index])) seen += 1;
    if (seen === digitCount) return index + 1;
  }
  return formatted.length;
}
