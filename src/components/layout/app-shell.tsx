"use client";

import { useEffect, useState, type ReactNode } from "react";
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

  function setCollapsed(collapsed: boolean) {
    setIsSidebarCollapsed(collapsed);
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${SIDEBAR_PREFERENCE_COOKIE}=${collapsed}; Path=/; Max-Age=${SIDEBAR_PREFERENCE_MAX_AGE}; SameSite=Lax${secure}`;
  }

  function toggleDesktopSidebar() {
    setCollapsed(!isSidebarCollapsed);
  }

  function toggleMenu() {
    if (window.matchMedia("(min-width: 64rem)").matches) {
      toggleDesktopSidebar();
    } else {
      setIsMobileMenuOpen((open) => !open);
    }
  }

  useEffect(() => {
    function handleShortcut(event: KeyboardEvent) {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.key.toLowerCase() !== "b"
      ) {
        return;
      }
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName))
      ) {
        return;
      }
      event.preventDefault();
      toggleMenu();
    }

    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  });

  return (
    <div className="min-h-dvh overflow-x-clip">
      <a
        href="#main-content"
        className="bg-primary text-primary-foreground focus:ring-ring sr-only focus:not-sr-only focus:fixed focus:start-3 focus:top-3 focus:z-[100] focus:rounded-lg focus:px-4 focus:py-2 focus:ring-2 focus:outline-none"
      >
        رفتن به محتوای اصلی
      </a>

      <Topbar
        user={user}
        unreadNotificationCount={unreadNotificationCount}
        mobileMenuOpen={isMobileMenuOpen}
        sidebarCollapsed={isSidebarCollapsed}
        onMobileMenuClick={() => setIsMobileMenuOpen((open) => !open)}
        onDesktopSidebarClick={toggleDesktopSidebar}
      />

      <aside
        aria-label="ناوبری برنامه"
        className={`bg-background fixed inset-y-14 start-0 z-20 hidden transition-[width] duration-200 motion-reduce:transition-none lg:flex ${isSidebarCollapsed ? "w-16" : "w-64"}`}
      >
        <AppSidebar collapsed={isSidebarCollapsed} />
      </aside>

      <main
        id="main-content"
        tabIndex={-1}
        className={`min-h-[calc(100dvh-3.5rem)] min-w-0 transition-[padding] duration-200 outline-none motion-reduce:transition-none ${isSidebarCollapsed ? "lg:ps-16" : "lg:ps-64"}`}
      >
        {children}
      </main>

      <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
        <SheetContent
          side="start"
          aria-labelledby="mobile-navigation-title"
          className="bg-background top-14 h-[calc(100dvh-3.5rem)] w-[min(18rem,88vw)] gap-0 border-0 p-0 shadow-xl lg:hidden"
        >
          <SheetTitle id="mobile-navigation-title" className="sr-only">
            ناوبری اصلی
          </SheetTitle>
          <AppSidebar
            navigationId="mobile-navigation"
            onNavigate={() => setIsMobileMenuOpen(false)}
          />
        </SheetContent>
      </Sheet>
    </div>
  );
}
