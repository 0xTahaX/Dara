"use client";

import Link from "next/link";
import { Bell, Menu, Search } from "lucide-react";
import { BrandLogo } from "@/components/dara";
import { Button } from "@/components/ui/button";
import type { AppUser } from "@/lib/auth/server-user";
import { UserMenu } from "./user-menu";

export function Topbar({
  user,
  unreadNotificationCount,
  mobileMenuOpen,
  sidebarCollapsed,
  onMobileMenuClick,
  onDesktopSidebarClick,
}: {
  user: AppUser;
  unreadNotificationCount: number;
  mobileMenuOpen: boolean;
  sidebarCollapsed: boolean;
  onMobileMenuClick: () => void;
  onDesktopSidebarClick: () => void;
}) {
  return (
    <header className="border-border bg-background/95 sticky top-0 z-40 flex h-14 w-full items-center justify-between gap-2 border-b px-3 backdrop-blur sm:px-5">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={mobileMenuOpen ? "بستن منوی اصلی" : "باز کردن منوی اصلی"}
          aria-expanded={mobileMenuOpen}
          aria-controls="primary-navigation"
          className="size-10 shrink-0 focus-visible:ring-2 focus-visible:ring-offset-2 lg:hidden"
          onClick={onMobileMenuClick}
          data-mobile-menu-trigger
        >
          <Menu className="size-[19px]" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={
            sidebarCollapsed ? "باز کردن نوار کناری" : "جمع کردن نوار کناری"
          }
          aria-expanded={!sidebarCollapsed}
          aria-controls="primary-navigation"
          aria-keyshortcuts="Control+B Meta+B"
          className="hidden size-10 shrink-0 focus-visible:ring-2 focus-visible:ring-offset-2 lg:inline-flex"
          onClick={onDesktopSidebarClick}
          data-desktop-menu-trigger
        >
          <Menu className="size-[19px]" aria-hidden="true" />
        </Button>
        <BrandLogo className="shrink-0" />
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="جستجوی سراسری، هنوز فعال نیست"
          title="جستجوی سراسری هنوز فعال نیست"
          disabled
          className="size-10"
        >
          <Search className="size-[18px]" aria-hidden="true" />
        </Button>
        <Link
          href="/notes"
          aria-label={
            unreadNotificationCount
              ? `اعلان‌ها، ${unreadNotificationCount} خوانده‌نشده`
              : "اعلان‌ها"
          }
          title="اعلان‌ها"
          className="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring relative inline-flex size-10 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2"
        >
          <Bell className="size-[18px]" aria-hidden="true" />
          {unreadNotificationCount > 0 && (
            <span
              className="bg-danger ring-background absolute -end-1 -top-1 grid min-h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] leading-none text-white ring-2"
              aria-hidden="true"
            >
              {unreadNotificationCount > 9 ? "9+" : unreadNotificationCount}
            </span>
          )}
        </Link>
        <UserMenu user={user} />
      </div>
    </header>
  );
}
