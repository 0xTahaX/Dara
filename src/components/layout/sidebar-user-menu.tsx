"use client";

import { ChevronUp, LogOut, Moon, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { AppUser } from "@/lib/auth/server-user";

export function SidebarUserMenu({
  user,
  collapsed,
  onNavigate,
}: {
  user: AppUser;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const nextThemeLabel = resolvedTheme === "dark" ? "پوستهٔ روشن" : "پوستهٔ تیره";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`منوی کاربر: ${user.name}`}
          title={collapsed ? user.name : undefined}
          className={
            collapsed
              ? "min-h-11 w-full justify-center rounded-xl p-1"
              : "min-h-11 w-full justify-start gap-2 rounded-xl px-2"
          }
        >
          <span className="bg-primary/10 text-primary grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold">
            {user.initials}
          </span>
          {!collapsed && (
            <span className="min-w-0 flex-1 text-start">
              <span className="block truncate text-sm font-semibold">
                {user.name}
              </span>
              <span className="text-caption text-muted-foreground block truncate">
                {user.email}
              </span>
            </span>
          )}
          {!collapsed && (
            <ChevronUp
              className="text-muted-foreground size-4 shrink-0"
              aria-hidden="true"
            />
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-56">
        <DropdownMenuLabel className="text-foreground max-w-64 truncate px-3 pt-2 text-sm">
          {user.name}
        </DropdownMenuLabel>
        <p className="text-caption text-muted-foreground truncate px-3 pb-2">
          {user.email}
        </p>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10">
          <Link href="/profile" onClick={onNavigate}>
            <UserRound aria-hidden="true" />
            پروفایل
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem
          className="min-h-10"
          onSelect={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          {resolvedTheme === "dark" ? (
            <Sun aria-hidden="true" />
          ) : (
            <Moon aria-hidden="true" />
          )}
          {nextThemeLabel}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem asChild className="min-h-10">
            <button
              type="submit"
              onClick={onNavigate}
              className="flex w-full items-center gap-2 text-start"
            >
              <LogOut aria-hidden="true" />
              خروج از حساب
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
