import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { getAuthenticatedContext } from "@/lib/auth/server-user";
import { getRepositories } from "@/features/shared/data-repositories";
import { getTodayIso } from "@/lib/format/today";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [{ appUser }, requestHeaders] = await Promise.all([
    getAuthenticatedContext(),
    headers(),
  ]);
  if (!appUser) {
    const next = getSafeRedirectPath(requestHeaders.get("x-dara-path"));
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  const notesRepository = (await getRepositories()).notes;
  await notesRepository.syncDueNotifications(getTodayIso());
  const unreadNotificationCount =
    await notesRepository.unreadNotificationCount();
  return (
    <AppShell user={appUser} unreadNotificationCount={unreadNotificationCount}>
      {children}
    </AppShell>
  );
}
