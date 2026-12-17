import * as ProgressPrimitive from "@radix-ui/react-progress";
import { cn } from "@/lib/utils";

// Shows an accessible determinate progress value with a soft green fill.
export function Progress({
  className,
  value,
  ...props
}: ProgressPrimitive.ProgressProps) {
  const safeValue = value == null ? 0 : Math.min(100, Math.max(0, value));

  return (
    <ProgressPrimitive.Root
      data-slot="progress"
      value={safeValue}
      className={cn(
        "bg-muted relative h-2 w-full overflow-hidden rounded-full",
        className,
      )}
      {...props}
    >
      <ProgressPrimitive.Indicator
        className="bg-primary h-full w-full flex-1 rounded-full transition-transform"
        style={{ transform: `translateX(${100 - safeValue}%)` }}
      />
    </ProgressPrimitive.Root>
  );
}
