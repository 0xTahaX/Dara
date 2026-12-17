import { describe, expect, it } from "vitest";
import { MarketQuoteService } from "@/lib/market-data/service";
import {
  MarketProviderError,
  type MarketDataProvider,
  type MarketQuote,
} from "@/lib/market-data/types";

function provider(
  id: string,
  displayName: string,
  fetchQuotes: () => Promise<MarketQuote[]>,
  overrides: Partial<MarketDataProvider> = {},
): MarketDataProvider {
  return {
    id,
    displayName,
    cacheTtlMs: 60,
    staleAfterMs: 120,
    fetchQuotes,
    ...overrides,
  };
}

function quote(source: string, price: string, fetchedAt: number): MarketQuote {
  return {
    symbol: `${source.toLowerCase()}:sample`,
    price,
    currency: "IRT",
    source,
    fetchedAt: new Date(fetchedAt).toISOString(),
    stale: false,
  };
}

describe("independent quote caching and stale/error states", () => {
  it("marks a quote stale at the provider threshold", async () => {
    let now = 1_000_000;
    const firstFetchedAt = now;
    const p = provider("one", "Provider One", async () => [
      quote("Provider One", "250", firstFetchedAt),
    ]);
    const service = new MarketQuoteService([p], () => now);

    expect((await service.getSnapshot()).providers[0]).toMatchObject({
      status: "ok",
      quotes: [{ price: "250", stale: false }],
    });
    now += 120;
    expect((await service.getSnapshot()).providers[0]).toMatchObject({
      status: "stale",
      quotes: [{ price: "250", stale: true }],
    });
  });

  it("isolates provider failure and never substitutes a different source", async () => {
    const good = provider("good", "Good Provider", async () => [
      quote("Good Provider", "294511", 2_000_000),
    ]);
    const broken = provider("broken", "Broken Provider", async () => {
      throw new MarketProviderError("UPSTREAM_UNAVAILABLE");
    });
    const service = new MarketQuoteService([good, broken], () => 2_000_000);
    const snapshot = await service.getSnapshot();

    expect(snapshot.providers[0]).toMatchObject({
      provider: "Good Provider",
      status: "ok",
      quotes: [{ source: "Good Provider", price: "294511", stale: false }],
    });
    expect(snapshot.providers[1]).toMatchObject({
      provider: "Broken Provider",
      status: "error",
      quotes: [],
      error: "UPSTREAM_UNAVAILABLE",
    });
    expect(snapshot.providers[0]?.quotes[0]?.source).not.toBe(
      "Broken Provider",
    );
  });

  it("returns only the same provider's last valid quote as stale on failure", async () => {
    let now = 3_000_000;
    let fail = false;
    const p = provider("one", "Provider One", async () => {
      if (fail) throw new MarketProviderError("TIMEOUT");
      return [quote("Provider One", "12.5", now)];
    });
    const service = new MarketQuoteService([p], () => now);
    await service.getSnapshot();

    now += 61;
    fail = true;
    const snapshot = await service.getSnapshot();
    expect(snapshot.providers[0]).toMatchObject({
      status: "stale",
      error: "TIMEOUT",
      quotes: [{ source: "Provider One", price: "12.5", stale: true }],
    });
  });

  it("does not cache invalid, non-positive, or currency-mismatched quote values", async () => {
    const p = provider("one", "Provider One", async () => [
      quote("Provider One", "0", 4_000_000),
      quote("Provider One", "-3", 4_000_000),
      quote("Another Provider", "99", 4_000_000),
      { ...quote("Provider One", "99", 4_000_000), currency: "BTC" as "IRT" },
    ]);
    const snapshot = await new MarketQuoteService(
      [p],
      () => 4_000_000,
    ).getSnapshot();
    expect(snapshot.providers[0]).toMatchObject({
      status: "error",
      quotes: [],
      error: "INVALID_PROVIDER_PAYLOAD",
    });
  });

  it("does not request an upstream provider again before its 60-second cache expires", async () => {
    let now = 5_000_000;
    let calls = 0;
    const p = provider(
      "one",
      "Provider One",
      async () => {
        calls += 1;
        return [quote("Provider One", "1", now)];
      },
      { cacheTtlMs: 60_000, staleAfterMs: 120_000 },
    );
    const service = new MarketQuoteService([p], () => now);

    await service.getSnapshot();
    now += 59_999;
    await service.getSnapshot();
    expect(calls).toBe(1);
    now += 1;
    await service.getSnapshot();
    expect(calls).toBe(2);
  });
});
