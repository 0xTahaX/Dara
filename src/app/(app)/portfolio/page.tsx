import { MarketQuoteBoard } from "@/features/market-data/market-quote-board";
import { PortfolioEditor } from "@/features/portfolio/portfolio-editor";
import { PortfolioPageClient } from "@/features/portfolio/portfolio-page-client";
import { applyPortfolioMarketData } from "@/features/portfolio/repository";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";
import { getMarketDataSnapshot } from "@/lib/market-data/server";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const [repositories, marketSnapshot] = await Promise.all([
    getRepositories(),
    getMarketDataSnapshot(),
  ]);
  const [trades, marketData] = await Promise.all([
    repositories.portfolio.listTrades(),
    repositories.portfolio.marketData(),
  ]);
  const linkedTrades = applyPortfolioMarketData(trades, marketData);
  const marketProvider = marketSnapshot.providers.find(
    (provider) => provider.provider === "Nobitex",
  );
  return (
    <>
      <MarketQuoteBoard snapshot={marketSnapshot} kind="crypto" />
      <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
        <PortfolioEditor
          trades={linkedTrades}
          today={getTodayIso()}
          isMockData={repositories.isMockData}
          marketLinksAvailable={marketData.available}
          marketQuotes={marketProvider?.quotes ?? []}
          marketProvider={marketProvider}
        />
        <PortfolioPageClient
          trades={linkedTrades}
          today={getTodayIso()}
          isMockData={repositories.isMockData}
        />
      </div>
    </>
  );
}
