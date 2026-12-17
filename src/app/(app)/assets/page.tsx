import { AssetsPageClient } from "@/features/assets/assets-page-client";
import { MarketQuoteBoard } from "@/features/market-data/market-quote-board";
import { getRepositories } from "@/features/shared/data-repositories";
import { getMarketDataSnapshot } from "@/lib/market-data/server";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const today = getTodayIso();
  const [repositories, marketSnapshot] = await Promise.all([
    getRepositories(),
    getMarketDataSnapshot(),
  ]);
  const assets = await repositories.assets.list(today);
  return (
    <>
      <MarketQuoteBoard snapshot={marketSnapshot} kind="assets" />
      <AssetsPageClient
        assets={assets}
        today={today}
        isMockData={repositories.isMockData}
      />
    </>
  );
}
