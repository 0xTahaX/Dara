import type { ReactNode } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getSafeRedirectPath } from "@/lib/auth/redirect";
import { getAuthenticatedContext } from "@/lib/auth/server-user";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const [{ appUser }, requestHeaders] = await Promise.all([
    getAuthenticatedContext(),
    headers(),
  ]);
  if (!appUser) {
    const next = getSafeRedirectPath(requestHeaders.get("x-dara-path"));
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  return <AppShell user={appUser}>{children}</AppShell>;
}
