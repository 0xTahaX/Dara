"use client";

import { useState, type ReactNode } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Topbar } from "@/components/layout/topbar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { AppUser } from "@/lib/auth/server-user";

// Keeps the desktop sidebar fixed while the page content scrolls independently.
export function AppShell({
  children,
  user,
  unreadNotificationCount,
}: {
  children: ReactNode;
  user: AppUser;
  unreadNotificationCount: number;
}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-dvh overflow-x-clip">
      <a
        href="#main-content"
        className="bg-primary text-primary-foreground focus:ring-ring sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:px-4 focus:py-2 focus:ring-2 focus:outline-none"
      >
        رفتن به محتوای اصلی
      </a>

      <aside
        aria-label="ناوبری برنامه"
        className="border-border bg-card fixed inset-y-0 start-0 z-40 hidden w-72 border-e lg:flex"
      >
        <AppSidebar />
      </aside>

      <div className="min-h-dvh lg:ps-72">
        <Topbar
          onMenuClick={() => setIsMobileMenuOpen(true)}
          user={user}
          unreadNotificationCount={unreadNotificationCount}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-[calc(100dvh-4rem)] min-w-0 outline-none"
        >
          {children}
        </main>
      </div>

      <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
        <SheetContent
          side="start"
          className="w-[min(18rem,88vw)] gap-0 p-0 lg:hidden"
        >
          <SheetTitle className="sr-only">منوی اصلی</SheetTitle>
          <AppSidebar onNavigate={() => setIsMobileMenuOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
  );
}
