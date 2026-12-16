import { PortfolioPageClient } from "@/features/portfolio/portfolio-page-client";
import { getRepositories } from "@/features/shared/data-repositories";
import { PortfolioEditor } from "@/features/portfolio/portfolio-editor";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const repositories = await getRepositories();
  const trades = await repositories.portfolio.listTrades();
  return (
    <div className="mx-auto w-full max-w-[1600px] space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PortfolioEditor
        trades={trades}
        today={getTodayIso()}
        isMockData={repositories.isMockData}
      />
      <PortfolioPageClient
        trades={trades}
        today={getTodayIso()}
        isMockData={repositories.isMockData}
      />
    </div>
  );
}
