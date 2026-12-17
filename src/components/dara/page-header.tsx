import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Establishes a Persian-first heading hierarchy and an optional primary action.
export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  action,
  className,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-start justify-between gap-4",
        className,
      )}
    >
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="bg-primary/10 text-primary mt-1 grid size-10 place-items-center rounded-xl">
            <Icon size={20} aria-hidden="true" />
          </span>
        )}
        <div>
          <h1 className="text-page-title font-bold tracking-tight">{title}</h1>
          {subtitle && (
            <p className="text-muted-foreground mt-1 text-sm">{subtitle}</p>
          )}
        </div>
      </div>
      {action && <div className="ms-auto">{action}</div>}
    </header>
  );
}
