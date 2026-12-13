import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/dara";
import { APP_VERSION } from "@/config/app";
import { SidebarNavigation } from "./sidebar-navigation";
import { signOutAction } from "@/app/actions/auth";

// Provides the shared logo, navigation, and account footer for both sidebars.
export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-border flex h-16 shrink-0 items-center border-b px-6">
        <Logo className="text-2xl" />
      </div>
      <SidebarNavigation onNavigate={onNavigate} />
      <div className="border-border shrink-0 border-t px-3 py-3">
        <form action={signOutAction}>
          <Button
            type="submit"
            variant="ghost"
            className="text-muted-foreground w-full justify-start"
          >
            <LogOut className="size-4" aria-hidden="true" />
            خروج از حساب
          </Button>
        </form>
        <p className="text-caption text-muted-foreground px-3 pt-2">
          نسخه {APP_VERSION}
        </p>
      </div>
    </div>
  );
}
