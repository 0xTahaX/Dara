import { formatNumberFa } from "@/lib/format/numbers";
import { toUsdCentsFromToman } from "./usd-equivalent";
import type {
  MarketQuote,
  ProviderMarketSnapshot,
} from "@/lib/market-data/types";

export function formatUsdCents(cents: bigint) {
  const major = cents / 100n;
  const minor = (cents % 100n).toString().padStart(2, "0");
  return `${formatNumberFa(`${major}.${minor}`)} USD`;
}

export function UsdEquivalentLine({
  amount,
  quote,
  provider,
  now,
  enabled,
  className = "",
}: {
  amount: bigint | number | undefined;
  quote: MarketQuote | undefined;
  provider: ProviderMarketSnapshot | undefined;
  now: string;
  enabled: boolean;
  className?: string;
}) {
  if (!enabled || amount === undefined || BigInt(amount) < 0n) return null;
  const usd = toUsdCentsFromToman(BigInt(amount), quote, provider, now);
  return (
    <p className={`text-caption text-muted-foreground mt-1 ${className}`}>
      {usd ? (
        <>
          ≈ <bdi dir="ltr">{formatUsdCents(usd.amount)}</bdi>
        </>
      ) : (
        "معادل دلار در دسترس نیست"
      )}
    </p>
  );
}
