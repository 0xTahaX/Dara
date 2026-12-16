import { DebtsPageClient } from "@/features/debts/debts-page-client";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function DebtsPage() {
  const today = getTodayIso();
  const repositories = await getRepositories();
  const [debts, allAccounts] = await Promise.all([
    repositories.debts.list(today),
    repositories.accounts.list(),
  ]);
  return (
    <DebtsPageClient
      debts={debts}
      accounts={allAccounts.filter((account) => account.currency === "IRT")}
      today={today}
      isMockData={repositories.isMockData}
    />
  );
}
