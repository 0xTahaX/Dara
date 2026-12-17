import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// Communicates a recoverable error and optionally offers a retry action.
export function ErrorState({
  title = "بارگذاری با خطا مواجه شد",
  description = "لطفاً دوباره تلاش کنید.",
  action,
  className,
}: {
  title?: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "border-danger/20 bg-danger/5 flex flex-col items-center justify-center gap-2 rounded-xl border px-5 py-8 text-center",
        className,
      )}
    >
      <AlertTriangle className="text-danger mb-1 size-6" aria-hidden="true" />
      <h3 className="font-medium">{title}</h3>
      <p className="text-caption text-muted-foreground max-w-sm">
        {description}
      </p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
