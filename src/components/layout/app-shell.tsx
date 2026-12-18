"use client";

import { useState, type ReactNode } from "react";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { Topbar } from "@/components/layout/topbar";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { AppUser } from "@/lib/auth/server-user";

const SIDEBAR_PREFERENCE_COOKIE = "dara-sidebar-collapsed";
const SIDEBAR_PREFERENCE_MAX_AGE = 60 * 60 * 24 * 365;

export function AppShell({
  children,
  user,
  unreadNotificationCount,
  initialSidebarCollapsed,
}: {
  children: ReactNode;
  user: AppUser;
  unreadNotificationCount: number;
  initialSidebarCollapsed: boolean;
}) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(
    initialSidebarCollapsed,
  );

  function toggleSidebar() {
    const nextCollapsed = !isSidebarCollapsed;
    setIsSidebarCollapsed(nextCollapsed);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${SIDEBAR_PREFERENCE_COOKIE}=${nextCollapsed}; Path=/; Max-Age=${SIDEBAR_PREFERENCE_MAX_AGE}; SameSite=Lax${secure}`;
  }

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
        className={`border-border bg-card fixed inset-y-0 start-0 z-40 hidden border-e transition-[width] duration-200 lg:flex ${isSidebarCollapsed ? "w-20" : "w-72"}`}
      >
        <AppSidebar
          user={user}
          collapsed={isSidebarCollapsed}
          collapsible
          onToggleCollapse={toggleSidebar}
        />
      </aside>

      <div
        className={`min-h-dvh transition-[padding] duration-200 ${isSidebarCollapsed ? "lg:ps-20" : "lg:ps-72"}`}
      >
        <Topbar
          onMenuClick={() => setIsMobileMenuOpen(true)}
          unreadNotificationCount={unreadNotificationCount}
        />
        <main
          id="main-content"
          tabIndex={-1}
          className="min-h-[calc(100dvh-3.5rem)] min-w-0 outline-none"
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
          <AppSidebar
            user={user}
            navigationId="mobile-navigation"
            onNavigate={() => setIsMobileMenuOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
