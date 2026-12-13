import { DebtsPageClient } from "@/features/debts/debts-page-client";
import { debtsRepository } from "@/features/debts/repository";
import { getTodayIsoDate } from "@/lib/format/jalali-date";

export const dynamic = "force-dynamic";

export default async function DebtsPage() {
  const debts = await debtsRepository.list();
  return <DebtsPageClient debts={debts} today={getTodayIsoDate()} />;
}
