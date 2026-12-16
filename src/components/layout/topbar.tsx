"use client";

import Link from "next/link";
import { Bell, LogOut, Menu, Search, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/dara";
import { getNavigationHref } from "@/config/navigation";
import { signOutAction } from "@/app/actions/auth";
import type { AppUser } from "@/lib/auth/server-user";

// Keeps global, display-only controls in the app header.
export function Topbar({
  onMenuClick,
  user,
  unreadNotificationCount,
}: {
  onMenuClick: () => void;
  user: AppUser;
  unreadNotificationCount: number;
}) {
  const profileHref = getNavigationHref("profile");

  return (
    <header className="border-border bg-background/90 sticky top-0 z-30 flex h-16 items-center gap-2 border-b px-3 backdrop-blur sm:gap-3 sm:px-6">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label="باز کردن منوی اصلی"
        className="shrink-0 lg:hidden"
        onClick={onMenuClick}
      >
        <Menu className="size-[18px]" aria-hidden="true" />
      </Button>

      <div className="relative max-w-md min-w-0 flex-1">
        <label htmlFor="global-search" className="sr-only">
          جستجوی سراسری
        </label>
        <Search
          className="text-muted-foreground pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2"
          aria-hidden="true"
        />
        <Input
          id="global-search"
          type="search"
          placeholder="جستجو در دارا..."
          className="bg-card h-10 rounded-full ps-10"
        />
      </div>

      <Link
        href="/notes"
        aria-label={
          unreadNotificationCount
            ? `اعلان‌ها، ${unreadNotificationCount} خوانده‌نشده`
            : "اعلان‌ها"
        }
        title="اعلان‌ها"
        className="text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring relative inline-flex size-9 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2"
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

      <ThemeToggle />

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="h-10 shrink-0 gap-2 rounded-full px-1.5 sm:px-2"
            aria-label={`منوی کاربر: ${user.name}`}
          >
            <span className="bg-primary/10 text-primary grid size-8 place-items-center rounded-full text-sm font-semibold">
              {user.initials}
            </span>
            <span className="hidden items-center gap-2 text-start sm:flex">
              <span className="text-sm font-medium">{user.name}</span>
              <Badge
                variant="neutral"
                className="border-primary/20 bg-primary/10 text-primary"
              >
                {user.role}
              </Badge>
            </span>
            <UserRound
              className="text-muted-foreground hidden size-4 md:block"
              aria-hidden="true"
            />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <div className="px-2 py-2 sm:hidden">
            <p className="text-sm font-medium">{user.name}</p>
            <Badge
              variant="neutral"
              className="border-primary/20 bg-primary/10 text-primary mt-1"
            >
              {user.role}
            </Badge>
          </div>
          <DropdownMenuSeparator className="sm:hidden" />
          <DropdownMenuItem asChild>
            <Link href={profileHref}>
              <UserRound aria-hidden="true" />
              پروفایل
            </Link>
          </DropdownMenuItem>
          <form action={signOutAction}>
            <DropdownMenuItem asChild>
              <button
                type="submit"
                className="flex w-full items-center gap-2 text-start"
              >
                <LogOut aria-hidden="true" />
                خروج از حساب
              </button>
            </DropdownMenuItem>
          </form>
        </DropdownMenuContent>
      </DropdownMenu>
    </header>
  );
}
