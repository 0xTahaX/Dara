"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { NAVIGATION_ITEMS } from "@/config/navigation";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const NAVIGATION_GROUPS = ["روزمره", "برنامه‌ریزی", "سرمایه", "ابزار"] as const;

export function SidebarNavigation({
  onNavigate,
  collapsed = false,
  navigationId = "primary-navigation",
}: {
  onNavigate?: () => void;
  collapsed?: boolean;
  navigationId?: string;
}) {
  const pathname = usePathname();

  return (
    <TooltipProvider delayDuration={250}>
      <nav
        id={navigationId}
        aria-label="ناوبری اصلی"
        className={cn(
          "min-h-0 flex-1 overflow-y-auto py-3",
          collapsed ? "px-2" : "px-3",
        )}
      >
        <ul className="space-y-2">
          {NAVIGATION_GROUPS.map((group, groupIndex) => {
            const items = NAVIGATION_ITEMS.filter(
              (item) => item.group === group,
            );
            if (!items.length) return null;

            return (
              <li key={group}>
                {collapsed ? (
                  groupIndex > 0 && (
                    <div
                      role="separator"
                      aria-orientation="horizontal"
                      className="border-border mx-2 mb-2 border-t"
                    />
                  )
                ) : (
                  <h2 className="text-muted-foreground px-3 pt-2 pb-1 text-[11px] font-semibold tracking-wide">
                    {group}
                  </h2>
                )}
                <ul className="space-y-1">
                  {items.map(({ id, label, href, icon: Icon }) => {
                    const isActive =
                      pathname === href || pathname.startsWith(`${href}/`);
                    const link = (
                      <Link
                        href={href}
                        aria-label={label}
                        aria-current={isActive ? "page" : undefined}
                        onClick={onNavigate}
                        className={cn(
                          "focus-visible:ring-ring relative flex min-h-10 items-center gap-3 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:transition-none",
                          collapsed && "justify-center px-0",
                          isActive
                            ? "bg-primary/10 text-primary before:bg-primary font-semibold before:absolute before:inset-y-2 before:start-0 before:w-0.5 before:rounded-full"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground",
                        )}
                      >
                        <Icon
                          className="size-[18px] shrink-0"
                          aria-hidden="true"
                        />
                        {!collapsed && (
                          <span className="min-w-0 truncate">{label}</span>
                        )}
                      </Link>
                    );

                    return (
                      <li key={id}>
                        {collapsed ? (
                          <Tooltip>
                            <TooltipTrigger asChild>{link}</TooltipTrigger>
                            <TooltipContent side="left">{label}</TooltipContent>
                          </Tooltip>
                        ) : (
                          link
                        )}
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
        </ul>
      </nav>
    </TooltipProvider>
  );
}
