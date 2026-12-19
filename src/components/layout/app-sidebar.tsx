import { SidebarNavigation } from "./sidebar-navigation";

export function AppSidebar({
  collapsed = false,
  onNavigate,
  navigationId = "primary-navigation",
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
  navigationId?: string;
}) {
  return (
    <div className="bg-background flex h-full min-h-0 w-full flex-col">
      <SidebarNavigation
        collapsed={collapsed}
        onNavigate={onNavigate}
        navigationId={navigationId}
      />
    </div>
  );
}
