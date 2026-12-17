import { EmptyState, PageHeader } from "@/components/dara";
import { NAVIGATION_ITEMS, type NavigationItem } from "@/config/navigation";

// Renders a shared, intentionally content-free placeholder for an app route.
export function PlaceholderPage({ itemId }: { itemId: NavigationItem["id"] }) {
  const item = NAVIGATION_ITEMS.find(({ id }) => id === itemId);

  if (!item) {
    throw new Error(`Unknown navigation item: ${itemId}`);
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <PageHeader title={item.label} icon={item.icon} />
      <EmptyState
        icon={item.icon}
        title="این صفحه در حال ساخت است"
        description={`بخش «${item.label}» در یکی از فازهای بعدی آماده خواهد شد.`}
      />
    </div>
  );
}
