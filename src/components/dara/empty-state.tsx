import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Shows a calm Persian prompt when a section has no content yet.
export function EmptyState({
  title = "موردی برای نمایش نیست",
  description = "وقتی موردی اضافه شود، اینجا نمایش داده می‌شود.",
  icon: Icon = Inbox,
  action,
  className,
}: {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-border flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-5 py-8 text-center",
        className,
      )}
    >
      <span className="bg-muted text-muted-foreground mb-1 grid size-11 place-items-center rounded-full">
        <Icon size={20} aria-hidden="true" />
      </span>
      <h3 className="font-medium">{title}</h3>
      <p className="text-caption text-muted-foreground max-w-sm">
        {description}
      </p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
