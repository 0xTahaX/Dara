import { ReportsPageClient } from "@/features/reports/reports-page-client";
import { loadReportsPage } from "@/features/reports/loader";
import { parseReportPeriod } from "@/features/reports/report-period";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const period = parseReportPeriod(query.period);
  const today = getTodayIso();
  const data = await loadReportsPage(period, today);
  return <ReportsPageClient data={data} />;
}
