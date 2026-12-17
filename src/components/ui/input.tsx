import * as React from "react";
import { cn } from "@/lib/utils";

// Styles a compact text input with accessible focus and disabled states.
export const Input = React.forwardRef<
  HTMLInputElement,
  React.ComponentProps<"input">
>(({ className, type = "text", ...props }, ref) => (
  <input
    ref={ref}
    type={type}
    data-slot="input"
    className={cn(
      "border-border bg-background text-body text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-danger aria-invalid:ring-danger/20 flex h-10 w-full min-w-0 rounded-lg border px-3 py-2 shadow-sm outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
