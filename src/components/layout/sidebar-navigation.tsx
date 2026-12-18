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

// Highlights the current route; collapsed labels remain available to AT and tooltips.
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
          "min-h-0 flex-1 scrollbar-thin overflow-y-auto py-3",
          collapsed ? "px-2" : "px-3",
        )}
      >
        <ul className="space-y-1">
          {NAVIGATION_ITEMS.map(({ id, label, href, icon: Icon }) => {
            const isActive =
              pathname === href || pathname.startsWith(`${href}/`);
            const link = (
              <Link
                href={href}
                aria-label={label}
                aria-current={isActive ? "page" : undefined}
                onClick={onNavigate}
                className={cn(
                  "focus-visible:ring-ring focus-visible:ring-offset-card flex min-h-10 items-center gap-3 rounded-xl px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none",
                  collapsed && "justify-center px-0",
                  isActive
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <Icon className="size-[18px] shrink-0" aria-hidden="true" />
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
      </nav>
    </TooltipProvider>
  );
}
