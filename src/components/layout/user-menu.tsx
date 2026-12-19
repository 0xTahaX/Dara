"use client";

import { LogOut, Moon, Sun, UserRound } from "lucide-react";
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
import { APP_VERSION } from "@/config/app";
import type { AppUser } from "@/lib/auth/server-user";

export function UserMenu({ user }: { user: AppUser }) {
  const { resolvedTheme, setTheme } = useTheme();
  const nextThemeLabel = resolvedTheme === "dark" ? "حالت روز" : "حالت شب";

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          aria-label={`منوی کاربر ${user.initials} ${user.name}`}
          title={`منوی کاربر ${user.initials}`}
          className="size-10 shrink-0 rounded-full p-0 focus-visible:ring-2 focus-visible:ring-offset-2"
        >
          <span className="bg-primary/10 text-primary grid size-9 place-items-center rounded-full text-sm font-bold">
            {user.initials}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuLabel className="max-w-64 truncate px-3 pt-2 text-sm">
          {user.name}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild className="min-h-10">
          <Link href="/profile">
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
        <DropdownMenuLabel className="text-muted-foreground px-3 py-1 text-xs font-normal">
          نسخه {APP_VERSION}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem asChild className="min-h-10">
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
  );
}
