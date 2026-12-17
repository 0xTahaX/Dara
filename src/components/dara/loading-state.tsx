import { Skeleton } from "@/components/ui/skeleton";

// Reserves the shape of upcoming content while data is being loaded.
export function LoadingState({ items = 3 }: { items?: number }) {
  return (
    <div aria-busy="true" aria-label="در حال بارگذاری" className="space-y-3">
      <span className="sr-only">در حال بارگذاری</span>
      {Array.from({ length: Math.max(0, items) }, (_, index) => (
        <div
          key={index}
          className="border-border flex items-center gap-3 rounded-xl border p-4"
        >
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}
