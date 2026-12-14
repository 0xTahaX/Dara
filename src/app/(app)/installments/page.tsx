import { InstallmentsPageClient } from "@/features/installments/installments-page-client";
import { mapInstallmentError } from "@/features/installments/supabase-repository";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function InstallmentsPage() {
  const today = getTodayIso();
  const repositories = await getRepositories();
  let snapshot;
  let loadError: string | undefined;
  try {
    snapshot = await repositories.installments.load(today);
  } catch (error) {
    loadError = mapInstallmentError(error);
  }
  return (
    <InstallmentsPageClient
      plans={snapshot?.plans ?? []}
      installments={snapshot?.installments ?? []}
      payments={snapshot?.payments ?? []}
      accounts={snapshot?.accounts ?? []}
      today={today}
      isMockData={repositories.isMockData}
      loadError={loadError}
    />
  );
}
