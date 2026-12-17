import {
  MarketProviderError,
  type MarketDataProvider,
  type MarketDataSnapshot,
  type MarketQuote,
  type MarketProviderErrorCode,
  type ProviderMarketSnapshot,
} from "./types";

function failureCode(error: unknown): MarketProviderErrorCode {
  return error instanceof MarketProviderError
    ? error.code
    : "UPSTREAM_UNAVAILABLE";
}

function isPositiveDecimal(value: string): boolean {
  if (!/^(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return false;
  const [whole, fraction = ""] = value.split(".");
  return BigInt(`${whole}${fraction}`) > 0n;
}

function validQuote(
  quote: MarketQuote,
  provider: MarketDataProvider,
  now: number,
): boolean {
  const receivedAt = Date.parse(quote.fetchedAt);
  return (
    quote.currency === "IRT" &&
    quote.source === provider.displayName &&
    quote.symbol.length > 0 &&
    isPositiveDecimal(quote.price) &&
    Number.isFinite(receivedAt) &&
    receivedAt <= now + 5_000
  );
}

type CachedProviderResult = {
  fetchedAt: number;
  quotes: MarketQuote[];
  lastError?: MarketProviderErrorCode;
};

/**
 * Independent per-provider request throttling and last-good fallback.
 * The caller may additionally wrap each provider with a shared platform cache.
 */
export class MarketQuoteService {
  private readonly providerCache = new Map<string, CachedProviderResult>();
  private readonly lastGood = new Map<string, MarketQuote[]>();

  constructor(
    private readonly providers: readonly MarketDataProvider[],
    private readonly now: () => number = Date.now,
  ) {}

  async getSnapshot(): Promise<MarketDataSnapshot> {
    const providers = await Promise.all(
      this.providers.map((provider) => this.getProviderSnapshot(provider)),
    );
    return {
      fetchedAt: new Date(this.now()).toISOString(),
      providers,
    };
  }

  private async getProviderSnapshot(
    provider: MarketDataProvider,
  ): Promise<ProviderMarketSnapshot> {
    const now = this.now();
    const cached = this.providerCache.get(provider.id);
    if (cached && now - cached.fetchedAt < provider.cacheTtlMs) {
      return this.renderCached(provider, cached, now);
    }

    try {
      const receivedQuotes = await provider.fetchQuotes();
      const quotes = receivedQuotes.filter((quote) =>
        validQuote(quote, provider, now),
      );
      if (quotes.length === 0) {
        throw new MarketProviderError("INVALID_PROVIDER_PAYLOAD");
      }
      const newestTimestamp = Math.max(
        ...quotes.map((quote) => Date.parse(quote.fetchedAt)),
      );
      const entry: CachedProviderResult = {
        fetchedAt: newestTimestamp,
        quotes,
      };
      this.providerCache.set(provider.id, entry);
      this.lastGood.set(provider.id, quotes);
      return this.renderCached(provider, entry, now);
    } catch (error) {
      const code = failureCode(error);
      const lastGood = this.lastGood.get(provider.id);
      this.providerCache.set(provider.id, {
        fetchedAt: now,
        quotes: lastGood ?? [],
        lastError: code,
      });
      if (!lastGood?.length) {
        return {
          provider: provider.displayName,
          status: "error",
          quotes: [],
          error: code,
        };
      }
      return {
        provider: provider.displayName,
        status: "stale",
        quotes: lastGood.map((quote) => ({ ...quote, stale: true })),
        error: code,
      };
    }
  }

  private renderCached(
    provider: MarketDataProvider,
    entry: CachedProviderResult,
    now: number,
  ): ProviderMarketSnapshot {
    if (entry.quotes.length === 0) {
      return {
        provider: provider.displayName,
        status: "error",
        quotes: [],
        error: entry.lastError ?? "INVALID_PROVIDER_PAYLOAD",
      };
    }
    const age = Math.max(0, now - entry.fetchedAt);
    const staleByAge = age >= provider.staleAfterMs;
    const stale =
      staleByAge ||
      Boolean(entry.lastError) ||
      entry.quotes.some((q) => q.stale);
    return {
      provider: provider.displayName,
      status: stale ? "stale" : "ok",
      quotes: entry.quotes.map((quote) => ({
        ...quote,
        stale: stale || quote.stale,
      })),
      ...(entry.lastError ? { error: entry.lastError } : {}),
    };
  }
}
