import { AssetsPageClient } from "@/features/assets/assets-page-client";
import { assetsRepository } from "@/features/assets/repository";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function AssetsPage() {
  const assets = await assetsRepository.list();
  return <AssetsPageClient assets={assets} today={getTodayIso()} />;
}
