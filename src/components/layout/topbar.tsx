"use client";

import Link from "next/link";
import { Bell, Menu, Search } from "lucide-react";
import { BrandLogo } from "@/components/dara";
import { Button } from "@/components/ui/button";

export function Topbar({
  onMenuClick,
  unreadNotificationCount,
}: {
  onMenuClick: () => void;
  unreadNotificationCount: number;
}) {
  return (
    <header className="border-border bg-background/95 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-3 backdrop-blur sm:gap-3 sm:px-6">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="باز کردن منوی اصلی"
        className="size-10 shrink-0 lg:hidden"
        onClick={onMenuClick}
      >
        <Menu className="size-[18px]" aria-hidden="true" />
      </Button>
      <BrandLogo className="lg:hidden" />

      <div className="ms-auto flex shrink-0 items-center gap-2">
        <Button
          type="button"
          variant="outline"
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
      </div>
    </header>
  );
}
