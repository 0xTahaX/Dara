import "server-only";

import { unstable_cache } from "next/cache";
import { MarketQuoteService } from "./service";
import { NerkhsanjProvider, NobitexProvider } from "./providers";

const nerkhsanj = new NerkhsanjProvider();
const nobitex = new NobitexProvider();

// Cache each provider independently in Next's shared data cache. Failed refreshes
// are thrown and are not cached as a successful quote; service-level last-good
// snapshots are still isolated by provider.
const fetchNerkhsanj = unstable_cache(
  () => nerkhsanj.fetchQuotes(),
  ["dara-market-nerkhsanj-v1"],
  { revalidate: nerkhsanj.cacheTtlMs / 1_000 },
);
const fetchNobitex = unstable_cache(
  () => nobitex.fetchQuotes(),
  ["dara-market-nobitex-v1"],
  { revalidate: nobitex.cacheTtlMs / 1_000 },
);

const cachedProviders = [
  { ...nerkhsanj, fetchQuotes: fetchNerkhsanj },
  { ...nobitex, fetchQuotes: fetchNobitex },
];

const globalForMarket = globalThis as typeof globalThis & {
  __daraMarketQuoteService?: MarketQuoteService;
};
const service =
  globalForMarket.__daraMarketQuoteService ??
  (globalForMarket.__daraMarketQuoteService = new MarketQuoteService(
    cachedProviders,
  ));

export function getMarketDataSnapshot() {
  return service.getSnapshot();
}
