import "server-only";

import { getRepositories } from "@/features/shared/data-repositories";
import { getGoalMonthWindow } from "./date-window";

// Reads goals and the Jalali month-to-date aggregate for one Tehran business day.
export async function loadGoalsForToday(today: string) {
  const window = getGoalMonthWindow(today);
  const repositories = await getRepositories();
  return repositories.goals.list({ today, monthStart: window.from, monthEnd: window.to });
}
