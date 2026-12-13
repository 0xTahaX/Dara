import { PortfolioPageClient } from "@/features/portfolio/portfolio-page-client";
import { portfolioRepository } from "@/features/portfolio/repository";
import { getTodayIsoDate } from "@/lib/format/jalali-date";

export const dynamic = "force-dynamic";

export default async function PortfolioPage() {
  const trades = await portfolioRepository.listTrades();
  return <PortfolioPageClient trades={trades} today={getTodayIsoDate()} />;
}
