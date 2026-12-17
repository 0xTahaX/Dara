import { AssetsPageClient } from "@/features/assets/assets-page-client";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const today = getTodayIso();
  const repositories = await getRepositories();
  const assets = await repositories.assets.list(today);
  return (
    <AssetsPageClient
      assets={assets}
      today={today}
      isMockData={repositories.isMockData}
    />
  );
}
