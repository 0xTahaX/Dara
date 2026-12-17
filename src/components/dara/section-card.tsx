import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

// Wraps related content with an optional icon and action in a consistent header.
export function SectionCard({
  title,
  icon: Icon,
  action,
  children,
  className,
  contentClassName,
}: {
  title: string;
  icon?: LucideIcon;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}) {
  return (
    <Card className={cn(className)}>
      <div className="border-border flex items-center justify-between gap-3 border-b px-4 py-3">
        <h2 className="text-section-title flex items-center gap-2 font-semibold">
          {Icon && <Icon className="text-primary size-4" aria-hidden="true" />}
          {title}
        </h2>
        {action}
      </div>
      <div className={cn("p-4", contentClassName)}>{children}</div>
    </Card>
  );
}
