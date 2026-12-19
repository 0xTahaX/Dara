import { AssetsPageClient } from "@/features/assets/assets-page-client";
import { MarketQuoteBoard } from "@/features/market-data/market-quote-board";
import { getRepositories } from "@/features/shared/data-repositories";
import {
  getCurrentIsoTimestamp,
  getTodayIso,
} from "@/lib/format/today";
import { getMarketDataSnapshot } from "@/lib/market-data/server";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const today = getTodayIso();
  const [repositories, marketSnapshot, cookieStore] = await Promise.all([
    getRepositories(),
    getMarketDataSnapshot(),
    cookies(),
  ]);
  const usdDisplayDefault =
    cookieStore.get("show_usd_equivalents")?.value !== "0";
  const [assets, marketLinks] = await Promise.all([
    repositories.assets.list(today),
    repositories.assets.marketLinks(),
  ]);
  const assetsWithMarketSymbols = assets.map((asset) => ({
    ...asset,
    marketSymbol: marketLinks.symbols[asset.id] ?? null,
  }));
  const marketProvider = marketSnapshot.providers.find(
    (provider) => provider.provider === "نرخ‌سنج",
  );
  return (
    <>
      <MarketQuoteBoard snapshot={marketSnapshot} kind="assets" />
      <AssetsPageClient
        assets={assetsWithMarketSymbols}
        today={today}
        isMockData={repositories.isMockData}
        marketLinksAvailable={marketLinks.available}
        marketQuotes={marketProvider?.quotes ?? []}
        marketProvider={marketProvider}
        marketNow={getCurrentIsoTimestamp()}
        usdDisplayDefault={usdDisplayDefault}
      />
    </>
  );
}
