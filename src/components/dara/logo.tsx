import { cn } from "@/lib/utils";

// Shows the required temporary text-only DARA wordmark until logo artwork is supplied.
export function Logo({
  className,
  compact = false,
}: {
  className?: string;
  compact?: boolean;
}) {
  return (
    <span
      aria-label="Dara"
      className={cn(
        "text-foreground inline-flex items-center font-black tracking-[0.14em]",
        className,
      )}
    >
      {compact ? "D" : "DARA"}
    </span>
  );
}
