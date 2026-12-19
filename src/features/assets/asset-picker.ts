import {
  ASSET_MARKET_SYMBOLS,
  TRADE_MARKET_SYMBOLS,
} from "@/lib/market-data/market-link";
import type { AssetCategory } from "./types";

type ProviderAssetOption = {
  id: string;
  symbol: string;
  name: string;
  category: Exclude<AssetCategory, "cash">;
  unit: string;
  group: "ارز" | "طلا و سکه" | "نقره" | "رمزارز";
  aliases: string[];
  live: boolean;
};

const currencySymbols = new Set([
  "dollar",
  "euro",
  "yuan",
  "aed",
  "lira",
  "pound",
  "cad",
  "aud",
  "chf",
  "sar",
  "qar",
  "kwd",
  "omr",
  "iqd",
  "afn",
  "rub",
  "inr",
]);

const tickers: Record<string, string> = {
  dollar: "USD",
  euro: "EUR",
  yuan: "CNY",
  aed: "AED",
  lira: "TRY",
  pound: "GBP",
  cad: "CAD",
  aud: "AUD",
  chf: "CHF",
  sar: "SAR",
  qar: "QAR",
  kwd: "KWD",
  omr: "OMR",
  iqd: "IQD",
  afn: "AFN",
  rub: "RUB",
  inr: "INR",
};

const extraAliases: Record<string, string[]> = {
  dollar: ["dollar", "usd", "دلار"],
  euro: ["eur", "یورو"],
  yuan: ["cny", "rmb", "یوان"],
  gold: ["gold", "طلای 18", "طلای ۱۸", "۱۸ عیار"],
  gold24: ["gold24", "24k", "24 عیار", "۲۴ عیار"],
  coin: ["emami", "سکه امامی"],
  bahar: ["bahar", "بهار آزادی"],
  half: ["half coin", "نیم سکه"],
  quarter: ["quarter coin", "ربع سکه"],
  gram: ["gram coin", "سکه گرمی"],
  mesghal: ["mithqal", "مثقال"],
  silver: ["silver", "نقره", "نقره 999", "نقره ۹۹۹"],
};

const providerOptions: ProviderAssetOption[] = ASSET_MARKET_SYMBOLS.map(
  ([symbol, name]) => {
    const key = symbol.split(":").at(-1) ?? symbol;
    const isCurrency = currencySymbols.has(key);
    const isSilver = key === "silver";
    const isCoin = ["coin", "bahar", "half", "quarter", "gram"].includes(key);
    return {
      id: symbol,
      symbol,
      name,
      category: "gold_fx",
      unit: isCurrency
        ? "واحد ارز"
        : isCoin
          ? "عدد"
          : key === "mesghal"
            ? "مثقال"
            : "گرم",
      group: isCurrency ? "ارز" : isSilver ? "نقره" : "طلا و سکه",
      aliases: [key, tickers[key] ?? "", ...(extraAliases[key] ?? [])],
      live: true,
    };
  },
);

const cryptoOptions: ProviderAssetOption[] = TRADE_MARKET_SYMBOLS.map(
  ([symbol, label]) => {
    const ticker = symbol.split(":").at(-1)?.split("-")[0]?.toUpperCase() ?? "";
    const name = label.split(" · ").at(-1) ?? label;
    return {
      id: `manual-crypto-${ticker.toLowerCase()}`,
      symbol,
      name,
      category: "crypto",
      unit: "واحد",
      group: "رمزارز",
      aliases: [ticker, label, name, "رمزارز"],
      live: false,
    };
  },
);

export const PROVIDER_ASSET_OPTIONS = [...providerOptions, ...cryptoOptions];
export const MANUAL_ASSET_OPTION_ID = "manual-asset";

const digitMap: Record<string, string> = {
  "۰": "0",
  "۱": "1",
  "۲": "2",
  "۳": "3",
  "۴": "4",
  "۵": "5",
  "۶": "6",
  "۷": "7",
  "۸": "8",
  "۹": "9",
  "٠": "0",
  "١": "1",
  "٢": "2",
  "٣": "3",
  "٤": "4",
  "٥": "5",
  "٦": "6",
  "٧": "7",
  "٨": "8",
  "٩": "9",
};

export function normalizeAssetSearch(value: string): string {
  return value
    .toLocaleLowerCase("fa-IR")
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[۰-۹٠-٩]/g, (digit) => digitMap[digit] ?? digit)
    .replace(/[\u200c\u200d\u200e\u200f\uFEFF]/g, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function searchAssetOptions(query: string): ProviderAssetOption[] {
  const normalizedQuery = normalizeAssetSearch(query);
  if (!normalizedQuery) return [...PROVIDER_ASSET_OPTIONS];
  return PROVIDER_ASSET_OPTIONS.filter((option) =>
    [option.name, option.symbol, ...option.aliases]
      .map(normalizeAssetSearch)
      .some((candidate) => candidate.includes(normalizedQuery)),
  );
}

export type { ProviderAssetOption };
