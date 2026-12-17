import "server-only";

import {
  MarketProviderError,
  type MarketDataProvider,
  type MarketQuote,
} from "./types";

export const NERKHSANJ_LIVE_URL =
  "https://nerkh.jahankhahan.shop/data/live.json";
export const NOBITEX_MARKET_STATS_URL =
  "https://apiv2.nobitex.ir/market/stats?dstCurrency=rls";

export type FetchLike = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

type ProviderOptions = {
  fetcher?: FetchLike;
  now?: () => Date;
  timeoutMs?: number;
};

const DEFAULT_TIMEOUT_MS = 5_000;
const ONE_MINUTE_MS = 60_000;
const TWO_MINUTES_MS = 120_000;
const NOBITEX_MARKETS = new Set(["btc-rls", "eth-rls", "usdt-rls"]);

async function getJson(
  url: string,
  fetcher: FetchLike,
  timeoutMs: number,
): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetcher(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "Dara-MarketData/1.0",
      },
      signal: controller.signal,
      cache: "no-store",
    });

    if (response.status === 429) {
      throw new MarketProviderError("RATE_LIMITED");
    }
    if (!response.ok) {
      throw new MarketProviderError("UPSTREAM_UNAVAILABLE");
    }

    try {
      return await response.json();
    } catch {
      if (controller.signal.aborted) {
        throw new MarketProviderError("TIMEOUT");
      }
      throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
    }
  } catch (error) {
    if (error instanceof MarketProviderError) throw error;
    if (controller.signal.aborted) {
      throw new MarketProviderError("TIMEOUT");
    }
    throw new MarketProviderError("UPSTREAM_UNAVAILABLE");
  } finally {
    clearTimeout(timer);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Convert JSON numbers/strings to a finite exact decimal text, rejecting invalid prices. */
export function positiveDecimal(value: unknown): string | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  if (
    typeof value === "number" &&
    (!Number.isFinite(value) ||
      (Number.isInteger(value) && !Number.isSafeInteger(value)))
  )
    return null;

  const text = String(value).trim();
  if (text.length === 0 || text.length > 64) return null;
  const match = /^(?:0|[1-9]\d*)(?:\.(\d+))?$/.exec(text);
  if (!match) return null;

  const [integer, fraction = ""] = text.split(".");
  const coefficient = BigInt(`${integer}${fraction}`);
  if (coefficient <= 0n) return null;
  return fraction ? `${integer}.${fraction}` : integer;
}

/** Rials are 10 per toman. Shift the decimal point exactly; no float rounding. */
export function rialsToTomans(value: string): string {
  const match = /^(0|[1-9]\d*)(?:\.(\d+))?$/.exec(value);
  if (!match) throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
  const integer = match[1];
  const fraction = match[2] ?? "";
  const digits = `${integer}${fraction}`;
  const scale = fraction.length + 1;
  const padded = digits.padStart(scale + 1, "0");
  const split = padded.length - scale;
  const whole = padded.slice(0, split).replace(/^0+(?=\d)/, "");
  const decimal = padded.slice(split).replace(/0+$/, "");
  return decimal ? `${whole}.${decimal}` : whole;
}

function sourceTimestamp(date: unknown, time: unknown): string | undefined {
  if (typeof date !== "string" || !/^\d{4}\/\d{2}\/\d{2}$/.test(date)) {
    return undefined;
  }
  if (typeof time !== "string") return undefined;
  if (time === "") return `${date} (closed-market snapshot; no time published)`;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return undefined;
  return `${date} ${time} Asia/Tehran`;
}

const NERKHSANJ_SYMBOLS = {
  dollar: "nerkhsanj:dollar",
  euro: "nerkhsanj:euro",
  yuan: "nerkhsanj:yuan",
  aed: "nerkhsanj:aed",
  lira: "nerkhsanj:lira",
  pound: "nerkhsanj:pound",
  cad: "nerkhsanj:cad",
  aud: "nerkhsanj:aud",
  chf: "nerkhsanj:chf",
  sar: "nerkhsanj:sar",
  qar: "nerkhsanj:qar",
  kwd: "nerkhsanj:kwd",
  omr: "nerkhsanj:omr",
  iqd: "nerkhsanj:iqd",
  afn: "nerkhsanj:afn",
  rub: "nerkhsanj:rub",
  inr: "nerkhsanj:inr",
  gold: "nerkhsanj:gold",
  gold24: "nerkhsanj:gold24",
  coin: "nerkhsanj:coin",
  bahar: "nerkhsanj:bahar",
  half: "nerkhsanj:half",
  quarter: "nerkhsanj:quarter",
  gram: "nerkhsanj:gram",
  mesghal: "nerkhsanj:mesghal",
  silver: "nerkhsanj:silver",
} as const;

export class NerkhsanjProvider implements MarketDataProvider {
  readonly id = "nerkhsanj";
  readonly displayName = "نرخ‌سنج";
  readonly cacheTtlMs = ONE_MINUTE_MS;
  readonly staleAfterMs = TWO_MINUTES_MS;
  private readonly fetcher: FetchLike;
  private readonly now: () => Date;
  private readonly timeoutMs: number;

  constructor(options: ProviderOptions = {}) {
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? (() => new Date(Date.now()));
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async fetchQuotes(): Promise<MarketQuote[]> {
    const data = await getJson(
      NERKHSANJ_LIVE_URL,
      this.fetcher,
      this.timeoutMs,
    );
    if (!isRecord(data) || !isRecord(data.rates)) {
      throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
    }

    const updatedAt = sourceTimestamp(data.date, data.time);
    if (!updatedAt) throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
    const closedMarket = data.time === "";
    const fetchedAt = this.now().toISOString();
    const quotes: MarketQuote[] = [];

    for (const [providerSymbol, symbol] of Object.entries(NERKHSANJ_SYMBOLS)) {
      const price = positiveDecimal(data.rates[providerSymbol]);
      if (!price) continue;
      quotes.push({
        symbol,
        price,
        currency: "IRT",
        source: this.displayName,
        fetchedAt,
        sourceUpdatedAt: updatedAt,
        stale: closedMarket,
      });
    }

    if (quotes.length === 0) {
      throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
    }
    // Nerkhsanj also publishes tether and bitcoin, but these are deliberately
    // omitted: the user's primary crypto source is Nobitex, without fallback.
    return quotes;
  }
}

export class NobitexProvider implements MarketDataProvider {
  readonly id = "nobitex";
  readonly displayName = "Nobitex";
  readonly cacheTtlMs = ONE_MINUTE_MS;
  readonly staleAfterMs = ONE_MINUTE_MS;
  private readonly fetcher: FetchLike;
  private readonly now: () => Date;
  private readonly timeoutMs: number;

  constructor(options: ProviderOptions = {}) {
    this.fetcher = options.fetcher ?? fetch;
    this.now = options.now ?? (() => new Date(Date.now()));
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async fetchQuotes(): Promise<MarketQuote[]> {
    const data = await getJson(
      NOBITEX_MARKET_STATS_URL,
      this.fetcher,
      this.timeoutMs,
    );
    if (!isRecord(data) || data.status !== "ok" || !isRecord(data.stats)) {
      throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
    }

    const fetchedAt = this.now().toISOString();
    const quotes: MarketQuote[] = [];
    for (const [market, rawStats] of Object.entries(data.stats)) {
      if (!NOBITEX_MARKETS.has(market) || !isRecord(rawStats)) continue;
      // The endpoint returns RLS (rial); Dara's IRT is toman, at exactly 10 RLS/IRT.
      // Use only documented `latest`; do not silently substitute mark/bestBuy/bestSell.
      const latestRials = positiveDecimal(rawStats.latest);
      if (!latestRials) continue;
      quotes.push({
        symbol: `nobitex:${market}`,
        price: rialsToTomans(latestRials),
        currency: "IRT",
        source: this.displayName,
        fetchedAt,
        sourceUpdatedAt:
          "زمان دریافت پاسخ Nobitex؛ پاسخ market/stats زمان معامله را نمی‌دهد",
        stale: rawStats.isClosed === true,
      });
    }

    if (quotes.length === 0) {
      throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
    }
    return quotes;
  }
}
