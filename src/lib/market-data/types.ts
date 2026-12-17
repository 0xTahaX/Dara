export type MarketCurrency = "IRT";

export type MarketQuote = {
  /** Provider-qualified stable symbol, e.g. `nobitex:usdt-rls`. */
  symbol: string;
  /** Exact base-10 decimal string; never a JS floating-point calculation. */
  price: string;
  currency: MarketCurrency;
  source: string;
  /** Time Dara received the upstream response, not necessarily the trade time. */
  fetchedAt: string;
  /** Provider-published timestamp as documented; kept verbatim when not ISO. */
  sourceUpdatedAt?: string;
  /** Provider signals a closed market / no intraday update time. */
  stale: boolean;
};

export type MarketProviderErrorCode =
  | "TIMEOUT"
  | "RATE_LIMITED"
  | "UPSTREAM_UNAVAILABLE"
  | "INVALID_PROVIDER_PAYLOAD";

export class MarketProviderError extends Error {
  constructor(
    readonly code: MarketProviderErrorCode,
    message = code,
  ) {
    super(message);
    this.name = "MarketProviderError";
  }
}

export type MarketDataProvider = {
  readonly id: string;
  readonly displayName: string;
  /** Age after which a successful quote must be labelled stale. */
  readonly staleAfterMs: number;
  /** Maximum interval between upstream attempts for this provider. */
  readonly cacheTtlMs: number;
  fetchQuotes(): Promise<MarketQuote[]>;
};

export type ProviderMarketSnapshot = {
  provider: string;
  status: "ok" | "stale" | "error";
  quotes: MarketQuote[];
  error?: MarketProviderErrorCode;
};

export type MarketDataSnapshot = {
  fetchedAt: string;
  providers: ProviderMarketSnapshot[];
};
