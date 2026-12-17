import type { MarketQuote } from "./types";

export const ASSET_MARKET_SYMBOLS = [
  ["nerkhsanj:dollar", "دلار آمریکا"],
  ["nerkhsanj:euro", "یورو"],
  ["nerkhsanj:yuan", "یوان چین"],
  ["nerkhsanj:aed", "درهم امارات"],
  ["nerkhsanj:lira", "لیر ترکیه"],
  ["nerkhsanj:pound", "پوند انگلیس"],
  ["nerkhsanj:cad", "دلار کانادا"],
  ["nerkhsanj:aud", "دلار استرالیا"],
  ["nerkhsanj:chf", "فرانک سوئیس"],
  ["nerkhsanj:sar", "ریال عربستان"],
  ["nerkhsanj:qar", "ریال قطر"],
  ["nerkhsanj:kwd", "دینار کویت"],
  ["nerkhsanj:omr", "ریال عمان"],
  ["nerkhsanj:iqd", "دینار عراق"],
  ["nerkhsanj:afn", "افغانی"],
  ["nerkhsanj:rub", "روبل روسیه"],
  ["nerkhsanj:inr", "روپیه هند"],
  ["nerkhsanj:gold", "هر گرم طلای ۱۸ عیار"],
  ["nerkhsanj:gold24", "هر گرم طلای ۲۴ عیار"],
  ["nerkhsanj:coin", "سکه امامی"],
  ["nerkhsanj:bahar", "سکه بهار آزادی"],
  ["nerkhsanj:half", "نیم‌سکه"],
  ["nerkhsanj:quarter", "ربع‌سکه"],
  ["nerkhsanj:gram", "سکه گرمی"],
  ["nerkhsanj:mesghal", "مثقال طلا"],
  ["nerkhsanj:silver", "هر گرم نقرهٔ ۹۹۹"],
] as const;

export const TRADE_MARKET_SYMBOLS = [
  ["nobitex:btc-rls", "BTC/RLS · بیت‌کوین"],
  ["nobitex:eth-rls", "ETH/RLS · اتریوم"],
  ["nobitex:usdt-rls", "USDT/RLS · تتر"],
] as const;

const tradeSymbolMap: Readonly<Record<string, string>> = {
  BTC: "nobitex:btc-rls",
  ETH: "nobitex:eth-rls",
  USDT: "nobitex:usdt-rls",
};

export function expectedTradeMarketSymbol(symbol: string): string | null {
  return tradeSymbolMap[symbol.trim().toUpperCase()] ?? null;
}

export function isIrtMarketCurrency(currencyCode: string): boolean {
  return currencyCode === "IRT";
}

function decimalParts(
  text: string,
): { coefficient: bigint; scale: number } | null {
  const match = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;
  const fraction = match[2] ?? "";
  return {
    coefficient: BigInt(`${match[1]}${fraction}`),
    scale: fraction.length,
  };
}

/** Multiply exact decimal factors and half-even round once to an integer IRT minor unit. */
export function multiplyDecimalToMinor(
  price: string,
  quantity: string,
): string | null {
  const left = decimalParts(price);
  const right = decimalParts(quantity);
  if (!left || !right || left.coefficient <= 0n || right.coefficient <= 0n)
    return null;
  const numerator = left.coefficient * right.coefficient;
  const denominator = 10n ** BigInt(left.scale + right.scale);
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  const twice = remainder * 2n;
  const rounded =
    twice > denominator || (twice === denominator && quotient % 2n !== 0n)
      ? quotient + 1n
      : quotient;
  return rounded > 0n && rounded <= BigInt(Number.MAX_SAFE_INTEGER)
    ? rounded.toString()
    : null;
}

export function decimalToMinor(price: string): string | null {
  return multiplyDecimalToMinor(price, "1");
}

export function getMarketQuote(
  quotes: readonly MarketQuote[],
  symbol?: string | null,
) {
  return symbol ? quotes.find((quote) => quote.symbol === symbol) : undefined;
}

export function formatMarketFetchedAt(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "زمان نامشخص";
  return new Intl.DateTimeFormat("fa-IR-u-ca-persian", {
    timeZone: "Asia/Tehran",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}
