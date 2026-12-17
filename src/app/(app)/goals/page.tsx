import { GoalsPageClient } from "@/features/goals/goals-page-client";
import { loadGoalsForToday } from "@/features/goals/loader";
import { getTodayIso } from "@/lib/format/today";

export const dynamic = "force-dynamic";

export default async function GoalsPage() {
  const today = getTodayIso();
  const goals = await loadGoalsForToday(today);
  return <GoalsPageClient goals={goals} today={today} />;
}
