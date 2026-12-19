import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";
import type { Money } from "@/lib/money";

export const USD_IRT_SYMBOL = "nerkhsanj:dollar";
export const USD_IRT_MAX_AGE_MS = 120_000;

function positiveDecimalParts(value: string) {
  const match = /^(0|[1-9][0-9]*)(?:\.([0-9]+))?$/.exec(value);
  if (!match) return null;
  const fraction = match[2] ?? "";
  const coefficient = BigInt(`${match[1]}${fraction}`);
  if (coefficient <= 0n) return null;
  return { coefficient, scale: fraction.length };
}

export function isFreshNerkhsanjQuote(
  quote: MarketQuote | undefined,
  provider: ProviderMarketSnapshot | undefined,
  now: string,
): quote is MarketQuote {
  if (!quote || !provider) return false;
  if (
    quote.currency !== "IRT" ||
    quote.source !== "نرخ‌سنج" ||
    quote.stale ||
    provider.provider !== "نرخ‌سنج" ||
    provider.status !== "ok"
  ) {
    return false;
  }
  const rateTime = Date.parse(quote.fetchedAt);
  const currentTime = Date.parse(now);
  if (!Number.isFinite(rateTime) || !Number.isFinite(currentTime)) return false;
  const age = currentTime - rateTime;
  return age >= 0 && age < USD_IRT_MAX_AGE_MS;
}

export function toUsdCentsFromToman(
  tomanAmount: bigint,
  quote: MarketQuote | undefined,
  provider: ProviderMarketSnapshot | undefined,
  now: string,
): Money | null {
  if (
    tomanAmount <= 0n ||
    !quote ||
    quote.symbol !== USD_IRT_SYMBOL ||
    !isFreshNerkhsanjQuote(quote, provider, now)
  ) {
    return null;
  }

  const rate = positiveDecimalParts(quote.price);
  if (!rate) return null;
  const numerator = tomanAmount * 100n * 10n ** BigInt(rate.scale);
  const cents = (numerator + rate.coefficient / 2n) / rate.coefficient;
  return { amount: cents, currency: "USD" };
}
