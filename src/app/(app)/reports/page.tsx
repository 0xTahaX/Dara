import { ReportsPageClient } from "@/features/reports/reports-page-client";
import { loadReportsPage } from "@/features/reports/loader";
import { parseReportPeriod } from "@/features/reports/report-period";
import { getTodayIsoDate } from "@/lib/format/jalali-date";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = await searchParams;
  const period = parseReportPeriod(query.period);
  const today = getTodayIsoDate(new Date());
  const data = await loadReportsPage(period, today);
  return <ReportsPageClient data={data} />;
}
