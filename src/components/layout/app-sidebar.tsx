import { PanelRightClose, PanelRightOpen } from "lucide-react";
import { BrandLogo } from "@/components/dara";
import { Button } from "@/components/ui/button";
import { APP_VERSION } from "@/config/app";
import type { AppUser } from "@/lib/auth/server-user";
import { SidebarNavigation } from "./sidebar-navigation";
import { SidebarUserMenu } from "./sidebar-user-menu";

export function AppSidebar({
  user,
  collapsed = false,
  collapsible = false,
  onToggleCollapse,
  onNavigate,
  navigationId = "primary-navigation",
}: {
  user: AppUser;
  collapsed?: boolean;
  collapsible?: boolean;
  onToggleCollapse?: () => void;
  onNavigate?: () => void;
  navigationId?: string;
}) {
  return (
    <div className="bg-card flex h-full min-h-0 w-full flex-col">
      <div className={cnHeader(collapsed)}>
        <BrandLogo compact={collapsed} className="shrink-0" />
        {collapsible && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              collapsed ? "باز کردن نوار کناری" : "جمع کردن نوار کناری"
            }
            aria-expanded={!collapsed}
            aria-controls="primary-navigation"
            title={collapsed ? "باز کردن نوار کناری" : "جمع کردن نوار کناری"}
            onClick={onToggleCollapse}
            className="size-10 shrink-0"
          >
            {collapsed ? (
              <PanelRightOpen className="size-[18px]" aria-hidden="true" />
            ) : (
              <PanelRightClose className="size-[18px]" aria-hidden="true" />
            )}
          </Button>
        )}
      </div>
      <SidebarNavigation
        collapsed={collapsed}
        onNavigate={onNavigate}
        navigationId={navigationId}
      />
      <div
        className={
          collapsed
            ? "border-border shrink-0 border-t p-2"
            : "border-border shrink-0 border-t px-3 py-3"
        }
      >
        <SidebarUserMenu
          user={user}
          collapsed={collapsed}
          onNavigate={onNavigate}
        />
        {!collapsed && (
          <p className="text-caption text-muted-foreground px-3 pt-2">
            نسخه {APP_VERSION}
          </p>
        )}
      </div>
    </div>
  );
}

function cnHeader(collapsed: boolean) {
  return collapsed
    ? "border-border flex h-16 shrink-0 items-center justify-center gap-0 border-b px-0"
    : "border-border flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4";
}
