import * as React from "react";
import { cn } from "@/lib/utils";

// Styles a multiline input with the same focus and error language as Input.
export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    data-slot="textarea"
    className={cn(
      "border-border bg-background text-body text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/30 aria-invalid:border-danger aria-invalid:ring-danger/20 flex min-h-24 w-full resize-y rounded-lg border px-3 py-2 shadow-sm outline-none focus-visible:ring-2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-2",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";
